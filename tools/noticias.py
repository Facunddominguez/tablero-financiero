"""Noticias de lo que se sigue: presentaciones a la SEC y Google News. Escribe data/noticias.json.

- SEC EDGAR: 8-K (con sus ítems), 10-Q, 10-K, 6-K de los ADR y formulario 4 (agrupado por empresa y día).
- Google News RSS por empresa, en español y en inglés.
- No hay un acceso público estable a los hechos relevantes de BYMA ni de la CNV: para las argentinas se usan los 6-K.

Sin duplicados, con 30 días de historia. Cada fuente va por separado y, si falla, conserva lo anterior marcado
`stale`. La clasificación la pone tools/clasificar.py y queda guardada: una noticia ya clasificada no se repite.
"""
import datetime as dt
import email.utils
import hashlib
import html
import json
import re
import time
import unicodedata
import urllib.parse
import xml.etree.ElementTree as ET

import sec

DIAS = 30
MAXIMO_POR_TICKER = 40
MAXIMO_TOTAL = 900
MAXIMO_POR_BUSQUEDA = 8     # noticias nuevas por empresa e idioma en cada corrida
MAXIMO_POR_TICKER_DIA = 3   # de Google News: lo que no es relevante por reglas se corta acá, antes de mandarlo a la IA
VENTANA_HECHO_DIAS = 7      # ronda 8: el mismo hecho de la misma empresa se junta aunque lo cuenten en días distintos, hasta esta distancia
PARECIDO_TITULOS = 0.6      # parte de las palabras que comparten dos titulares del mismo idioma para ser el mismo hecho
EXTRACTOS_POR_CORRIDA = 10  # documentos de 6-K que se abren para tener de qué tratan
PRESUPUESTO_SEGUNDOS = 180
PAUSA_GOOGLE = 0.4
_reloj = time.monotonic
_dormir = time.sleep

FORMULARIOS = ("8-K", "8-K/A", "10-Q", "10-Q/A", "10-K", "10-K/A", "6-K", "6-K/A", "4", "4/A")
ITEMS_8K = {
    "1.01": "firmó un acuerdo importante", "1.02": "terminó un acuerdo importante", "1.03": "quiebra o concurso",
    "1.05": "incidente de ciberseguridad", "2.01": "compra o venta de activos concretada", "2.02": "resultados",
    "2.03": "nueva deuda importante", "2.04": "se aceleran obligaciones", "2.05": "costos de reestructuración",
    "2.06": "deterioro de activos", "3.01": "aviso sobre su cotización en bolsa", "3.02": "venta de acciones no registradas",
    "3.03": "cambian derechos de los accionistas", "4.01": "cambio de auditor", "4.02": "balances anteriores ya no son confiables",
    "5.01": "cambio de control", "5.02": "cambios de directivos o directores", "5.03": "cambios en el estatuto",
    "5.07": "votación de accionistas", "7.01": "información para inversores", "8.01": "otro hecho", "9.01": "anexos",
}
GOOGLE = {
    "es": ("hl=es-419&gl=AR&ceid=AR:es-419", '"{nombre}" when:7d'),
    "en": ("hl=en-US&gl=US&ceid=US:en", '"{nombre}" stock when:7d'),
}
# Páginas de cotización y de opciones que Google News mezcla con las noticias.
RUIDO = re.compile(r"cotizaci[oó]n e historial|stock price, (news|quote)|quote (&|and) history|\b[A-Z]{1,6}\d{6}[CP]\d{8}\b", re.I)
NOTA_BYMA = "No hay un acceso público estable a los hechos relevantes de BYMA ni de la CNV: para las empresas argentinas se usan sus 6-K ante la SEC y Google News."


def _fecha_ar(f):
    return f"{f[8:10]}/{f[5:7]}" if f else ""


def titulo_sec(forma, ticker, items, reporte, descripcion):
    base = forma.split("/")[0]
    correccion = " (corrección)" if forma.endswith("/A") else ""
    if base == "8-K":
        nombres = [ITEMS_8K.get(i, "ítem " + i) for i in items if i != "9.01"] or [ITEMS_8K["9.01"]]
        return f"8-K de {ticker}{correccion}: {'; '.join(nombres)}"
    if base == "10-Q":
        return f"10-Q de {ticker}{correccion}: informe trimestral" + (f" al {_fecha_ar(reporte)}" if reporte else "")
    if base == "10-K":
        return f"10-K de {ticker}{correccion}: informe anual"
    extra = "" if not descripcion or descripcion.upper() in (base, "FORM " + base, forma) else f" · {descripcion[:80]}"
    return f"6-K de {ticker}{correccion}: comunicado del emisor{extra}"


def desde_envios(datos, ticker, cik, desde):
    """Noticias desde la respuesta de data.sec.gov/submissions, de la fecha `desde` en adelante."""
    r = ((datos.get("filings") or {}).get("recent")) or {}
    columnas = ("accessionNumber", "filingDate", "form")
    if not all(isinstance(r.get(c), list) for c in columnas):
        raise RuntimeError(f"sec {ticker}: respuesta inesperada")
    out, formularios4 = [], {}
    for i, forma in enumerate(r["form"]):
        fecha = r["filingDate"][i]
        if forma not in FORMULARIOS or fecha < desde:
            continue
        celda = lambda c: (r.get(c) or [""] * (i + 1))[i] or ""  # noqa: E731
        acceso = r["accessionNumber"][i]
        if forma.split("/")[0] == "4":
            formularios4.setdefault(fecha, []).append(acceso)
            continue
        items = [x.strip() for x in celda("items").split(",") if x.strip()]
        doc = celda("primaryDocument")
        out.append({
            "id": "sec-" + acceso, "t": ticker, "fecha": celda("acceptanceDateTime")[:19] + "Z" if celda("acceptanceDateTime") else fecha,
            "fuente": "SEC", "medio": "SEC EDGAR", "idioma": "en", "forma": forma, "items": items,
            "titulo": titulo_sec(forma, ticker, items, celda("reportDate"), celda("primaryDocDescription")),
            "url": sec.URL_ARCHIVO.format(cik=cik, acceso=acceso.replace("-", ""), doc=doc) if doc else
                   f"https://www.sec.gov/Archives/edgar/data/{cik}/{acceso.replace('-', '')}/",
        })
    for fecha, accesos in formularios4.items():
        n = len(accesos)
        out.append({
            "id": f"sec-4-{ticker}-{fecha}", "t": ticker, "fecha": fecha, "fuente": "SEC", "medio": "SEC EDGAR", "idioma": "en",
            "forma": "4", "items": [], "cantidad": n,
            "titulo": f"Formulario 4 de {ticker}: {'una presentación' if n == 1 else f'{n} presentaciones'} de directivos",
            "url": f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik:010d}&type=4",
        })
    return out


CARATULA = re.compile(
    r"(?i)^(united states|securities and exchange commission|washington|form 6-k|report of foreign|pursuant to rule|"
    r"under the securities|for the month|commission file|\(exact name|\(translation|\(address|indicate by check|"
    r"form 20-f|yes\b|no\b|if .yes.|signature|[☐☒xX_\-\s|:]+$)")
# La carátula termina en el número de la regla 12g3-2(b), aunque venga partida en varias líneas.
FIN_CARATULA = re.compile(r"(?i)rule\s+12g3-2\s*\(b\)\s*:\s*82\s*-?[\s_.\d]*\)?")
FIRMA = re.compile(r"(?i)(\bsignatures?\s+)?pursuant to the requirements of the securities exchange act")
# Restos de carátula en un extracto ya guardado: hay que volver a leer el documento.
RESTOS = re.compile(r"(?i)check\s+mark|rule\s+12g3-2|form 20-f or form 40-f")


def extracto_de(documento):
    """Las primeras frases con contenido de un documento HTML de la SEC (sin la carátula ni las firmas)."""
    texto = re.sub(r"(?is)<(script|style|ix:header)\b.*?</\1>", " ", documento)
    texto = re.sub(r"(?i)</(p|div|tr|li|h\d)>|<br\s*/?>", "\n", texto)
    texto = html.unescape(re.sub(r"<[^>]+>", " ", texto)).replace("\xa0", " ")
    lineas = [x for x in (re.sub(r"\s+", " ", linea).strip() for linea in texto.splitlines()) if x]
    todo = " ".join(lineas)
    fin = list(FIN_CARATULA.finditer(todo))
    if fin:
        todo = todo[fin[-1].end():]
    else:  # sin esa marca, se sacan una por una las líneas de la carátula
        todo = " ".join(x for x in lineas if len(x) >= 40 and not CARATULA.search(x))
    todo = FIRMA.split(todo)[0]
    contiene = re.search(r"(?i)\bcontains\s*:\s*", todo[:400])  # "This Form 6-K for … contains: …"
    if contiene:
        todo = todo[contiene.end():]
    todo = re.sub(r"^\s*\d{1,2}\s*:\s*", "", todo)  # "1: Letter dated…"
    return todo[:600].strip(" .;:")


def desde_rss(texto, ticker, idioma, desde, maximo=MAXIMO_POR_BUSQUEDA):
    """Noticias de un RSS de Google News: las `maximo` más nuevas desde `desde`."""
    raiz = ET.fromstring(texto.encode("utf-8"))
    out = []
    for item in raiz.iter("item"):
        campo = lambda c: (item.findtext(c) or "").strip()  # noqa: E731
        titulo, enlace = campo("title"), campo("link")
        medio = campo("source")
        if not titulo or not enlace.startswith("http") or RUIDO.search(titulo):
            continue
        try:
            cuando = email.utils.parsedate_to_datetime(campo("pubDate")).astimezone(dt.timezone.utc)
        except (TypeError, ValueError):
            continue
        if cuando.date().isoformat() < desde:
            continue
        if medio and titulo.endswith(" - " + medio):
            titulo = titulo[: -len(medio) - 3].strip()
        out.append({
            "id": "gn-" + hashlib.sha256(f"{ticker}|{enlace}".encode()).hexdigest()[:20], "t": ticker,
            "fecha": cuando.strftime("%Y-%m-%dT%H:%M:%SZ"), "fuente": "Google News", "medio": medio[:60] or "Google News",
            "idioma": idioma, "titulo": titulo[:220], "url": enlace,
        })
    out.sort(key=lambda x: x["fecha"], reverse=True)
    return out[:maximo]


def huella_titulo(x):
    """Mismo titular de la misma empresa = misma noticia, aunque venga de otro medio o con otra puntuación."""
    t = unicodedata.normalize("NFKD", x["titulo"].lower()).encode("ascii", "ignore").decode()
    return x["t"], " ".join(re.findall(r"[a-z0-9]+", t))


# ---------- el mismo hecho, una sola noticia ----------
PALABRAS_VACIAS = frozenset(
    "a al algo con como cómo cual cuando de del desde donde e el ella ella en entre es esta este esto ha han hay la las le les lo los me mi "
    "mas más muy no o para pero por que qué se si sin sobre su sus tu un una uno unos unas y ya "
    "a an and are as at be been by for from has have how in is it its of on or that the their this to was were what when why will with "
    "stock stocks shares share acciones accion acción news noticias ceo cfo eeuu usa us black friday cyber monday wall street".split())
MAYUSCULAS_COMUNES = frozenset("The El La Los Las Un Una Is Are Why How What When Will Should Can Does Do Que Qué Por Para Como Cómo Cuando".split())


def _palabras(texto):
    t = unicodedata.normalize("NFKD", (texto or "").lower()).encode("ascii", "ignore").decode()
    return {w for w in re.findall(r"[a-z0-9]+", t) if w not in PALABRAS_VACIAS and (len(w) > 1 or w.isdigit())}


def _claves(texto, propias):
    """Nombres propios y cifras de un titular, sin lo que ya sabemos que comparten todas las noticias de la empresa."""
    out = set()
    for w in re.findall(r"[A-ZÁÉÍÓÚÑ][\w&.'-]+|\d[\d.,%]*", texto or ""):
        if w in MAYUSCULAS_COMUNES:
            continue
        for p in _palabras(w):
            if p not in propias:
                out.add(p)
    return out


def _texto_de(x):
    """Qué se compara: la línea que escribió la IA (siempre en castellano) o, sin ella, el titular."""
    ia = (x.get("por") or {}).get("proveedor") not in (None, "reglas")
    return (x.get("linea") if ia and x.get("linea") else x.get("titulo")) or "", ia


def mismo_hecho(a, b, propias=frozenset()):
    """¿Dos noticias de la misma empresa y el mismo día cuentan el mismo hecho? Mismo idioma: casi las mismas palabras.
    Distinto idioma (o línea de la IA contra titular): los mismos nombres propios y cifras."""
    ta, ia = _texto_de(a)
    tb, ib = _texto_de(b)
    pa, pb = _palabras(ta) - propias, _palabras(tb) - propias
    if not pa or not pb:
        return False
    if (a.get("idioma") == b.get("idioma") or (ia and ib)) and len(pa & pb) / len(pa | pb) >= PARECIDO_TITULOS:
        return True
    if a.get("idioma") == b.get("idioma") and not ia and not ib:
        return False  # dos titulares en el mismo idioma que no se parecen son hechos distintos aunque nombren a las mismas personas
    if ia and ib and a.get("categoria") != b.get("categoria"):
        return False
    ka, kb = _claves(ta, propias), _claves(tb, propias)
    comunes = ka & kb
    if not comunes:
        return False
    parte = len(comunes) / min(len(ka), len(kb))
    # entre dos titulares bastan dos nombres propios en común; con la línea de la IA de por medio, que casi se parezcan los tres
    minimo = 3 if (ia or ib) else 2
    return len(comunes) >= minimo and parte >= 0.6 or len(comunes) == 2 and parte >= 0.99


def _propias(x, nombres):
    """Palabras que comparten todas las noticias de una empresa: su ticker y su nombre."""
    return frozenset(_palabras(f"{x['t']} {(nombres or {}).get(x['t'], '')}"))


def _dias_entre(a, b):
    return abs((dt.date.fromisoformat(a["fecha"][:10]) - dt.date.fromisoformat(b["fecha"][:10])).days)


def _es_el_mismo(a, b, propias):
    """¿Son el mismo hecho? Si la IA ya dijo de cuál es (`mismo_que`, el id del hecho abierto que le mostraron), vale lo que dijo; si no, las
    reglas de `mismo_hecho`. Dos noticias de la misma empresa a más de 7 días de distancia nunca son el mismo hecho."""
    if _dias_entre(a, b) > VENTANA_HECHO_DIAS:
        return False
    nueva, vieja = sorted((a, b), key=lambda x: (x["fecha"], x["id"]), reverse=True)
    # (una noticia absorbida antes sigue siendo el mismo hecho: su id quedó en `ids` de la que la absorbió)
    if nueva.get("mismo_que") in {vieja["id"], *(vieja.get("ids") or [])} or vieja.get("mismo_que") in {nueva["id"], *(nueva.get("ids") or [])}:
        return True
    ia = lambda x: (x.get("por") or {}).get("proveedor") not in (None, "reglas")
    if nueva.get("mismo_que") and ia(vieja):
        return False  # la IA vio el hecho viejo entre los abiertos y dijo que este es otro (o es de otro): no se juntan por parecido de palabras
    return mismo_hecho(a, b, propias)


def agrupar(items, nombres=None, cuenta=None):
    """Junta en una sola las noticias de Google News de la misma empresa que cuentan el mismo hecho, aunque sean de días distintos
    (hasta 7 días entre una y otra), en el mismo idioma o en español e inglés. Con IA decide ella (`mismo_que`); sin IA, las reglas
    de `mismo_hecho`. La que queda lleva todas las fuentes (`fuentes`) y los identificadores de las que absorbió (`ids`), así una
    noticia absorbida no vuelve a entrar en la próxima corrida. Las de la SEC no se juntan."""
    grupos, resto = {}, []
    for x in items:
        (resto if x.get("fuente") == "SEC" else grupos.setdefault(x["t"], [])).append(x)
    salida = list(resto)
    for _, lista in sorted(grupos.items()):
        lista.sort(key=lambda x: x["fecha"], reverse=True)
        padre = list(range(len(lista)))

        def raiz(i):
            while padre[i] != i:
                padre[i] = padre[padre[i]]
                i = padre[i]
            return i
        propias = _propias(lista[0], nombres)
        for i in range(len(lista)):
            for j in range(i):
                if raiz(i) != raiz(j) and _es_el_mismo(lista[i], lista[j], propias):
                    padre[raiz(i)] = raiz(j)
        por_raiz = {}
        for i, x in enumerate(lista):
            por_raiz.setdefault(raiz(i), []).append(x)
        for miembros in por_raiz.values():
            if len(miembros) == 1:
                salida.append(miembros[0])
                continue
            # queda la que ya clasificó un modelo (la más importante) y, si no, la que está en castellano
            def preferencia(x):
                ia = (x.get("por") or {}).get("proveedor") not in (None, "reglas")
                return (not ia, -x.get("materialidad", 0) if ia else 0, x.get("idioma") != "es", x["fecha"])
            miembros.sort(key=preferencia)
            cabeza = dict(miembros[0])
            fuentes, ids = {}, set(cabeza.get("ids") or [])
            for x in miembros:
                for f in x.get("fuentes") or [{"medio": x.get("medio"), "url": x["url"], "idioma": x.get("idioma")}]:
                    fuentes.setdefault(f["url"], f)
                if x is not miembros[0]:
                    ids.add(x["id"])
                    ids.update(x.get("ids") or [])
            cabeza["fuentes"] = sorted(fuentes.values(), key=lambda f: (f.get("idioma") != "es", f.get("medio") or ""))
            cabeza["ids"] = sorted(ids)
            salida.append(cabeza)
            if cuenta is not None:
                cuenta["agrupadas"] = cuenta.get("agrupadas", 0) + len(miembros) - 1
    return salida


def tope_por_dia(items, cuenta=None, maximo=MAXIMO_POR_TICKER_DIA):
    """De Google News, como mucho `maximo` por empresa y día: se conservan siempre las que las reglas o la IA ven relevantes
    (materialidad 2 o más) y el resto, las más nuevas, hasta completar. Las de la SEC no tienen tope."""
    por_dia, salida = {}, []
    for x in items:
        if x.get("fuente") == "SEC":
            salida.append(x)
        else:
            por_dia.setdefault((x["t"], x["fecha"][:10]), []).append(x)
    for lista in por_dia.values():
        relevantes = [x for x in lista if x.get("materialidad", 0) >= 2]
        otras = sorted((x for x in lista if x.get("materialidad", 0) < 2), key=lambda x: (x.get("materialidad", 0), x["fecha"]), reverse=True)
        quedan = otras[:max(0, maximo - len(relevantes))]
        salida += relevantes + quedan
        if cuenta is not None:
            cuenta["tope_por_dia"] = cuenta.get("tope_por_dia", 0) + len(otras) - len(quedan)
    return salida


def fusionar(previas, nuevas, hoy, cuenta=None, nombres=None):
    """Une lo anterior con lo nuevo: sin duplicados, 30 días, el mismo hecho en una sola noticia, con tope por día y por
    empresa. Lo ya clasificado se conserva. `cuenta` (opcional) recibe cuántas se descartaron y por qué."""
    cuenta = {} if cuenta is None else cuenta
    desde = (dt.date.fromisoformat(hoy) - dt.timedelta(days=DIAS)).isoformat()
    absorbidas = {i for x in previas for i in x.get("ids") or []}
    por_id, titulos = {}, {}
    for x in list(previas) + list(nuevas):
        previo = por_id.get(x["id"])
        if previo:  # la misma presentación vuelve a aparecer: se actualiza sin perder la clasificación
            if x.get("cantidad", 0) > previo.get("cantidad", 0):
                previo.update({k: x[k] for k in ("titulo", "cantidad")})
            if x.get("extracto") and not previo.get("extracto"):
                previo["extracto"] = x["extracto"]
            continue
        if x["id"] in absorbidas:  # ya está dentro de otra noticia, con su fuente
            cuenta["repetidas"] = cuenta.get("repetidas", 0) + 1
            continue
        if x["fecha"][:10] < desde:
            cuenta["vencidas"] = cuenta.get("vencidas", 0) + 1
            continue
        if x["fuente"] != "SEC":
            h = huella_titulo(x)
            if h in titulos:
                cuenta["repetidas"] = cuenta.get("repetidas", 0) + 1
                continue
            titulos[h] = x["id"]
        por_id[x["id"]] = dict(x)
    items = tope_por_dia(agrupar(list(por_id.values()), nombres, cuenta), cuenta)
    orden = sorted(items, key=lambda x: (x.get("materialidad", 1), x["fecha"]), reverse=True)
    cuenta_t, elegidas = {}, []
    for x in orden:  # con el tope se quedan primero las más importantes y más nuevas
        cuenta_t[x["t"]] = cuenta_t.get(x["t"], 0) + 1
        if cuenta_t[x["t"]] <= MAXIMO_POR_TICKER:
            elegidas.append(x)
        else:
            cuenta["tope_por_empresa"] = cuenta.get("tope_por_empresa", 0) + 1
    return sorted(elegidas[:MAXIMO_TOTAL], key=lambda x: (x["fecha"], x["id"]), reverse=True)


def _estado(anterior, m, fallas, pedidos, aviso=None):
    """Estado de una fuente: viejo si falló todo lo que se pidió (o si no se pudo pedir)."""
    mal = bool(aviso) or (pedidos > 0 and fallas == pedidos) or pedidos == 0
    out = {"stale": mal, "actualizado": (anterior or {}).get("actualizado") if mal else m.ahora(),
           "pedidos": pedidos, "fallas": fallas}
    if aviso:
        out["aviso"] = aviso
    return out


def nombre_de(ticker, cfg, cik):
    """Con qué nombre se busca una empresa en las noticias."""
    propio = (cfg.get("nombres") or {}).get(ticker)
    if propio:
        return propio
    r = (cik.get("mapa") or {}).get(ticker)
    return sec.nombre_corto(r["nombre"]) if r else ticker


def buscar_sec(m, tickers, cik, desde, previas, limite):
    nuevas, pedidos, fallas = [], 0, 0
    for t in tickers:
        r = (cik.get("mapa") or {}).get(t)
        if not r or _reloj() > limite:
            continue
        pedidos += 1
        try:
            nuevas += desde_envios(sec.envios(m, r["cik"]), t, r["cik"], desde)
        except Exception as e:  # noqa: BLE001
            fallas += 1
            print(f"FALLA sec {t}: {type(e).__name__}")
    # de qué trata cada 6-K nuevo: se abre el documento (pocos por corrida)
    conocidas = {x["id"] for x in previas if "extracto" in x}
    abiertos = 0
    for x in sorted((x for x in nuevas if x["forma"].startswith("6-K") and x["id"] not in conocidas), key=lambda x: x["fecha"], reverse=True):
        if abiertos >= EXTRACTOS_POR_CORRIDA or _reloj() > limite:
            break
        abiertos += 1
        try:
            x["extracto"] = extracto_de(sec.pedir(m, x["url"], intentos=1))
        except Exception as e:  # noqa: BLE001
            print(f"FALLA 6-K {x['t']}: {type(e).__name__}")
    return nuevas, pedidos, fallas


def _sin_acentos(t):
    return " ".join(re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", (t or "").lower()).encode("ascii", "ignore").decode()))


def _nombra(titular, nombre):
    """¿El titular nombra la empresa, como palabra entera? ("visa" está en "Visa Inc." pero no en "visado")."""
    claro = _sin_acentos(nombre)
    return bool(claro) and f" {claro} " in f" {_sin_acentos(titular)} "


def buscar_google(m, tickers, cfg, cik, desde, limite, cuenta=None):
    """Google News por empresa. Con un ticker de una o dos letras (V, C, T…) se busca por el nombre de la empresa y solo
    valen los titulares que lo nombran; si no se sabe el nombre, no se busca (la letra sola trae cualquier cosa)."""
    nuevas, pedidos, fallas = [], 0, 0
    sin = set(cfg.get("sin_google") or [])
    cuenta = {} if cuenta is None else cuenta
    for t in tickers:
        if t in sin:
            continue
        nombre = nombre_de(t, cfg, cik)
        corto = len(t) <= 2
        if corto and nombre.upper() == t.upper():
            cuenta["sin_nombre"] = cuenta.get("sin_nombre", 0) + 1
            print(f"noticias: {t} tiene un ticker de {len(t)} letras y no se sabe su nombre: no se busca en Google")
            continue
        for idioma, (region, consulta) in GOOGLE.items():
            if _reloj() > limite:
                return nuevas, pedidos, fallas
            if corto and idioma == "es":
                consulta = '"{nombre}" acciones when:7d'
            q = urllib.parse.quote(consulta.format(nombre=nombre))
            pedidos += 1
            try:
                texto = m.bajar(f"https://news.google.com/rss/search?q={q}&{region}", intentos=1, timeout=15)
                hallazgos = desde_rss(texto, t, idioma, desde)
                if corto:  # el nombre tiene que estar en el titular
                    utiles = [x for x in hallazgos if _nombra(x["titulo"], nombre)]
                    cuenta["sin_la_empresa"] = cuenta.get("sin_la_empresa", 0) + len(hallazgos) - len(utiles)
                    hallazgos = utiles
                nuevas += hallazgos
            except Exception as e:  # noqa: BLE001
                fallas += 1
                print(f"FALLA noticias {t} {idioma}: {type(e).__name__}")
                if fallas >= 6 and fallas == pedidos:  # la fuente está caída: no insistir
                    return nuevas, pedidos, fallas
            _dormir(PAUSA_GOOGLE)
    return nuevas, pedidos, fallas


def correr(m, tickers):
    """Baja lo nuevo y deja data/noticias.json. Devuelve lo que guardó."""
    cfg = m.CFG.get("noticias") or {}
    anterior = m.leer("noticias.json")
    previas = anterior.get("items") or []
    for x in previas:  # un extracto que quedó con la carátula se vuelve a leer y a clasificar
        if RESTOS.search(x.get("extracto") or ""):
            for k in ("extracto", "materialidad", "categoria", "recomendacion", "linea", "por", "intentos_ia"):
                x.pop(k, None)
    hoy = m.hoy_argentina()
    desde = (dt.date.fromisoformat(hoy) - dt.timedelta(days=DIAS)).isoformat()
    cik = m.leer("sec_cik.json")
    inicio = _reloj()
    fuentes = dict(anterior.get("fuentes") or {})
    nuevas = []
    if not sec.user_agent():
        print("noticias: sin el secreto SEC_CONTACTO, se saltea la SEC")
        fuentes["sec"] = _estado(fuentes.get("sec"), m, 0, 0, "Falta el secreto SEC_CONTACTO")
    else:  # la SEC usa como mucho la mitad del tiempo
        n, p, f = buscar_sec(m, tickers, cik, desde, previas, inicio + PRESUPUESTO_SEGUNDOS / 2)
        nuevas += n
        fuentes["sec"] = _estado(fuentes.get("sec"), m, f, p)
    descartadas = {}
    n, p, f = buscar_google(m, tickers, cfg, cik, desde, inicio + PRESUPUESTO_SEGUNDOS, descartadas)
    nuevas += n
    fuentes["google"] = _estado(fuentes.get("google"), m, f, p)
    fuentes["byma"] = {"disponible": False, "nota": NOTA_BYMA}
    seguidos = set(tickers)
    nombres = {t: nombre_de(t, cfg, cik) for t in seguidos}
    antes = {x["id"] for x in previas}
    items = fusionar([x for x in previas if x.get("t") in seguidos], nuevas, hoy, descartadas, nombres)
    # cuántas entraron de las fuentes y cuántas se descartaron antes de mandarlas a la IA (lo anota clasificar.py en ia_uso.json)
    corrida = {"entraron": len(nuevas), "nuevas_guardadas": len([x for x in items if x["id"] not in antes]),
               "descartadas": dict(sorted(descartadas.items())), "guardadas": len(items)}
    salida = {"generado": m.ahora(), "fuentes": fuentes, "corrida": corrida, "items": items}
    m.escribir("noticias.json", salida)
    print(f"ok   noticias: {len(items)} guardadas, entraron {corrida['entraron']} y se descartaron {sum(descartadas.values())} {corrida['descartadas']} "
          f"(SEC {fuentes['sec']['fallas']}/{fuentes['sec']['pedidos']} fallas, Google {f}/{p} fallas)")
    return salida
