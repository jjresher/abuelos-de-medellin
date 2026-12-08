"""Verifica data/serie.json, data/fichas.json y data/comunas.geo.json contra docs/contrato-datos.md.

Uso: tmp/venv/bin/python -I scripts/verificar_datos.py [raiz_del_proyecto]
Solo lee. Imprime una linea OK/FALLA por chequeo.
"""
import json
import math
import os
import re
import sys

RAIZ = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(
    os.path.join(os.path.dirname(__file__), ".."))
RESULTADOS = []
QUIEBRES = []  # saltos <=15% en 2005/2018, informativos


def reg(ok, msg):
    RESULTADOS.append(("OK" if ok else "FALLA", msg))


def cargar(ruta):
    def rechazar(c):
        raise ValueError(f"constante no permitida: {c}")
    with open(ruta, encoding="utf-8") as f:
        return json.load(f, parse_constant=rechazar)


def hay_nan_o_inf(obj):
    if isinstance(obj, float):
        return not math.isfinite(obj)
    if isinstance(obj, dict):
        return any(hay_nan_o_inf(v) for v in obj.values())
    if isinstance(obj, list):
        return any(hay_nan_o_inf(v) for v in obj)
    return False


# ---------- nombres y codigos del contrato ----------
TERRITORIOS = {
    "01": ("Popular", "comuna"), "02": ("Santa Cruz", "comuna"), "03": ("Manrique", "comuna"),
    "04": ("Aranjuez", "comuna"), "05": ("Castilla", "comuna"), "06": ("Doce de Octubre", "comuna"),
    "07": ("Robledo", "comuna"), "08": ("Villa Hermosa", "comuna"), "09": ("Buenos Aires", "comuna"),
    "10": ("La Candelaria", "comuna"), "11": ("Laureles Estadio", "comuna"), "12": ("La América", "comuna"),
    "13": ("San Javier", "comuna"), "14": ("El Poblado", "comuna"), "15": ("Guayabal", "comuna"),
    "16": ("Belén", "comuna"), "50": ("San Sebastián de Palmitas", "corregimiento"),
    "60": ("San Cristóbal", "corregimiento"), "70": ("Altavista", "corregimiento"),
    "80": ("San Antonio de Prado", "corregimiento"), "90": ("Santa Elena", "corregimiento"),
}
ESTADOS = {"observado", "interpolado", "estimado"}
ANIOS = list(range(2000, 2051))
GRUPOS = ["pob_total", "pob_65_mas", "pob_menor_15"]


def indice(p):
    return round(100 * p["pob_65_mas"] / p["pob_menor_15"], 1) if p["pob_menor_15"] else None


def anio_cruce(serie):
    for p in serie:
        if p["indice"] is not None and p["indice"] >= 100:
            return p["anio"]
    return None


# ---------- fuentes declaradas ----------
def ids_fuentes():
    txt = open(os.path.join(RAIZ, "docs/fuentes.md"), encoding="utf-8").read()
    # IDs declarados: token MAYUSCULAS-con-guiones al inicio de un item de lista (con etiqueta opcional)
    decl = re.findall(
        r"^\s*-\s*(?:(?:Recomendada|Alternativa|Descartada|Local|Índice de origen|Página de origen)\s*:\s*)?"
        r"`?([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)`?", txt, re.M)
    decl += re.findall(r"`([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)`", txt)
    decl += re.findall(r"^- `([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)`", txt, re.M)
    return set(decl)


def validar_fuente(valor, ctx, declaradas, usadas):
    if not isinstance(valor, str) or not valor:
        reg(False, f"{ctx}: fuente vacia o no es texto ({valor!r})")
        return
    for parte in valor.split("+"):
        usadas.add(parte)
        if parte not in declaradas and parte != "SIN-DATO":
            reg(False, f"{ctx}: ID de fuente '{parte}' no existe en docs/fuentes.md")


# ---------- serie.json ----------
def chequear_serie(ruta, declaradas):
    s = cargar(ruta)
    usadas = set()
    reg(not hay_nan_o_inf(s), "serie.json: sin NaN ni Infinity")
    reg(s.get("anios") == ANIOS, "serie.json: anios son 2000..2050 (51 años ordenados)")
    reg(len(s.get("anios", [])) == 51, "serie.json: 51 años")
    terrs = s["territorios"]
    reg(len(terrs) == 21, f"serie.json: 21 territorios (hay {len(terrs)})")
    codigos = [t["codigo"] for t in terrs]
    reg(codigos == sorted(codigos) and set(codigos) == set(TERRITORIOS),
        "serie.json: códigos de territorios coinciden con el contrato y están ordenados")
    for t in terrs:
        nom, tipo = TERRITORIOS.get(t["codigo"], (None, None))
        reg(t.get("nombre") == nom and t.get("tipo") == tipo,
            f"serie.json territorio {t['codigo']}: nombre/tipo según contrato "
            f"(esperado {nom!r}/{tipo!r}, encontrado {t.get('nombre')!r}/{t.get('tipo')!r})")
    entidades = [("MED", s["ciudad"])] + [(t["codigo"], t) for t in terrs]
    estimados_ciudad = set()
    for cod, ent in entidades:
        serie = ent["serie"]
        lbl = "ciudad" if cod == "MED" else f"territorio {cod}"
        reg([p["anio"] for p in serie] == ANIOS, f"serie.json {lbl}: 51 puntos con años 2000..2050")
        malos = [p["anio"] for p in serie if not isinstance(p.get("estado"), str) or p["estado"] not in ESTADOS
                 or not isinstance(p.get("fuente"), str) or not p["fuente"]]
        reg(not malos, f"serie.json {lbl}: todos los puntos tienen fuente y estado válido {malos[:5]}")
        for p in serie:
            validar_fuente(p.get("fuente"), f"serie.json {lbl} {p['anio']}", declaradas, usadas)
        negativos = [(p["anio"], g) for p in serie for g in GRUPOS + ["indice"] if p[g] < 0]
        reg(not negativos, f"serie.json {lbl}: sin negativos {negativos[:3]}")
        for p in serie:
            if p["pob_menor_15"] + p["pob_65_mas"] > p["pob_total"]:
                reg(False, f"serie.json {lbl} {p['anio']}: menor15+65 supera pob_total")
                break
        # indice recalculado
        mal_idx = [p["anio"] for p in serie if p["indice"] != indice(p)]
        reg(not mal_idx, f"serie.json {lbl}: indice = round(100*65+/<15,1) en todos los años {mal_idx[:5]}")
        # anio_cruce
        esperado = anio_cruce(serie)
        reg(ent["anio_cruce"] == esperado,
            f"serie.json {lbl}: anio_cruce esperado {esperado}, encontrado {ent['anio_cruce']}")
        # saltos
        for g in GRUPOS:
            for a, b in zip(serie, serie[1:]):
                if a[g] == 0:
                    continue
                d = abs(b[g] / a[g] - 1)
                if d > 0.15:
                    reg(False, f"serie.json {lbl} {g} salto {a['anio']}->{b['anio']} de {d*100:.1f}% (>15%)")
                elif b["anio"] in (2005, 2018) and d > 0.0:
                    QUIEBRES.append(f"{lbl} {g} {a['anio']}->{b['anio']}: {d*100:.2f}%")
        if cod == "MED":
            estimados_ciudad = {p["anio"] for p in serie if p["estado"] == "estimado"}
    # resumen saltos
    reg(not any("(>15%)" in r[1] for r in RESULTADOS), "serie.json: ningún salto entre años consecutivos supera 15%")
    # suma de territorios = ciudad
    ciudad = {p["anio"]: p for p in s["ciudad"]["serie"]}
    desc_est, desc_obs = [], []
    for a in ANIOS:
        for g in GRUPOS:
            suma = sum(next(p for p in t["serie"] if p["anio"] == a)[g] for t in terrs)
            if suma != ciudad[a][g]:
                estado = ciudad[a]["estado"]
                (desc_est if estado == "estimado" else desc_obs).append((a, g, suma - ciudad[a][g]))
    reg(not desc_est, f"serie.json: en años estimados, Σ territorios = ciudad (diferencias {desc_est[:4]})")
    reg(not desc_obs, f"serie.json: en años observados, Σ territorios = ciudad (diferencias {desc_obs[:4]})")
    # metodo B: participacion constante desde ancla
    fallas_b = []
    for t in terrs:
        ser = {p["anio"]: p for p in t["serie"]}
        for a in ANIOS:
            if ser[a]["estado"] != "estimado":
                continue
            ancla = 2018 if a < 2018 else 2030
            def comp(p):
                # el metodo B aplica a los tres grupos; el 15-64 se deduce como pob_total - <15 - 65+
                return {"pob_65_mas": p["pob_65_mas"], "pob_menor_15": p["pob_menor_15"],
                        "mid_15_64": p["pob_total"] - p["pob_65_mas"] - p["pob_menor_15"]}
            cc = comp(ciudad[a])
            tancla = {k: sum(comp(next(p for p in u["serie"] if p["anio"] == ancla))[k] for u in terrs) for k in cc}
            tc = comp(ser[a])
            ta = comp(ser[ancla])
            for k in cc:
                teorico = cc[k] * ta[k] / tancla[k]
                if abs(tc[k] - teorico) >= 2.0:
                    fallas_b.append((t["codigo"], a, k))
    reg(not fallas_b, f"serie.json método B (estimados): comuna = ciudad × participación del ancla (±2 personas por grupo; 15–64 deducido) {fallas_b[:4]}")
    # fuentes de territorios fuera de 2018-2030
    reg(True, f"serie.json: IDs de fuente usados {sorted(usadas)}")
    return s, usadas


# ---------- fichas.json ----------
def chequear_fichas(ruta, declaradas, usadas):
    f = cargar(ruta)
    terr = f["territorios"]
    reg(len(terr) == 21 and set(terr) == set(TERRITORIOS), f"fichas.json: 21 claves con códigos del contrato (hay {len(terr)})")
    campos = ["personas_por_hogar", "estrato_predominante", "imcv", "pobreza_multidimensional",
              "equipamientos_salud", "equipamientos_asistencia_social", "estaciones_metro", "pct_area_amenaza_alta"]
    for cod, ficha in terr.items():
        reg(ficha.get("nombre") == TERRITORIOS.get(cod, (None,))[0], f"fichas.json {cod}: nombre según contrato")
        for c in campos:
            d = ficha.get(c)
            if not isinstance(d, dict) or set(d) != {"valor", "unidad", "fuente", "vigencia", "estado"}:
                reg(False, f"fichas.json {cod}.{c}: esquema Dato incompleto")
                continue
            validar_fuente(d["fuente"], f"fichas.json {cod}.{c}", declaradas, usadas)
            if d["estado"] not in ESTADOS:
                reg(False, f"fichas.json {cod}.{c}: estado inválido {d['estado']!r}")
            v = d["valor"]
            if v is None:
                if d["fuente"] != "SIN-DATO":
                    reg(False, f"fichas.json {cod}.{c}: valor null sin fuente SIN-DATO")
                continue
            if d["fuente"] == "SIN-DATO":
                reg(False, f"fichas.json {cod}.{c}: fuente SIN-DATO con valor {v}")
            if not isinstance(v, (int, float)) or isinstance(v, bool) or v < 0:
                reg(False, f"fichas.json {cod}.{c}: valor negativo o no numérico ({v})")
            if c == "estrato_predominante" and (v not in range(1, 7) or int(v) != v):
                reg(False, f"fichas.json {cod}.{c}: estrato debe ser int 1–6 ({v})")
            if c in ("imcv", "pobreza_multidimensional", "pct_area_amenaza_alta") and not 0 <= v <= 100:
                reg(False, f"fichas.json {cod}.{c}: fuera de 0–100 ({v})")
            if c in ("equipamientos_salud", "equipamientos_asistencia_social", "estaciones_metro") and int(v) != v:
                reg(False, f"fichas.json {cod}.{c}: debe ser entero ({v})")
    reg(not hay_nan_o_inf(f), "fichas.json: sin NaN ni Infinity")


# ---------- geojson ----------
def chequear_geo(ruta):
    tam = os.path.getsize(ruta)
    reg(tam < 150 * 1024, f"comunas.geo.json: pesa {tam/1024:.1f} KB (<150 KB)")
    g = cargar(ruta)
    reg(g.get("type") == "FeatureCollection" and "crs" not in g, "comunas.geo.json: FeatureCollection sin crs")
    feats = g["features"]
    reg(len(feats) == 21, f"comunas.geo.json: 21 features (hay {len(feats)})")
    codigos = [ft["properties"].get("codigo") for ft in feats]
    reg(set(codigos) == set(TERRITORIOS) and len(codigos) == 21,
        "comunas.geo.json: códigos de features = códigos del contrato, sin SN01/SN02")
    malos = [ft["properties"] for ft in feats if set(ft["properties"]) != {"codigo", "nombre", "tipo"}]
    reg(not malos, "comunas.geo.json: properties solo codigo/nombre/tipo")
    nombres_mal = [(ft["properties"]["codigo"], ft["properties"]["nombre"]) for ft in feats
                   if TERRITORIOS.get(ft["properties"]["codigo"], (None,))[0] != ft["properties"]["nombre"]
                   or ft["properties"].get("tipo") != TERRITORIOS.get(ft["properties"]["codigo"], (None, None))[1]]
    reg(not nombres_mal, f"comunas.geo.json: nombre/tipo según contrato {nombres_mal[:3]}")
    decimales = 0
    def recorrer(c):
        nonlocal decimales
        if isinstance(c, (int, float)):
            s = repr(float(c))
            if "." in s:
                decimales = max(decimales, len(s.split(".")[1].rstrip("0")))
        elif isinstance(c, list):
            for x in c:
                recorrer(x)
    for ft in feats:
        recorrer(ft["geometry"]["coordinates"])
    reg(decimales <= 5, f"comunas.geo.json: coordenadas con ≤5 decimales (máx {decimales})")


def main():
    declaradas = ids_fuentes()
    reg(len(declaradas) > 0, f"docs/fuentes.md: {len(declaradas)} IDs declarados")
    usadas = set()
    s, usadas = chequear_serie(os.path.join(RAIZ, "data/serie.json"), declaradas)
    chequear_fichas(os.path.join(RAIZ, "data/fichas.json"), declaradas, usadas)
    chequear_geo(os.path.join(RAIZ, "data/comunas.geo.json"))
    for estado, msg in RESULTADOS:
        print(f"{estado}: {msg}")
    print("--- quiebres documentados 2005/2018 (<=15%, no son FALLA) ---")
    for q in QUIEBRES:
        print(q)
    print(f"TOTAL OK={sum(1 for e,_ in RESULTADOS if e=='OK')} FALLA={sum(1 for e,_ in RESULTADOS if e=='FALLA')}")


if __name__ == "__main__":
    main()
