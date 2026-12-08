#!/usr/bin/env python3
"""Construye data/serie.json, data/fichas.json y data/comunas.geo.json.

Uso (desde la raiz del proyecto):  tmp/venv/bin/python scripts/construir_datos.py
Requiere openpyxl y shapely (>=2.1). Las filas de Medellin extraidas de los xlsx grandes
se guardan en tmp/cache_*.csv y no se vuelven a leer si ya existen.
"""
import csv, json, math, os, re, sys, unicodedata, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(ROOT, "tmp")
DATA = os.path.join(ROOT, "data")
VR = os.path.join(ROOT, "vendor-ref", "public", "data")
ANIOS = list(range(2000, 2051))

TERR = [("01","Popular","comuna"),("02","Santa Cruz","comuna"),("03","Manrique","comuna"),
 ("04","Aranjuez","comuna"),("05","Castilla","comuna"),("06","Doce de Octubre","comuna"),
 ("07","Robledo","comuna"),("08","Villa Hermosa","comuna"),("09","Buenos Aires","comuna"),
 ("10","La Candelaria","comuna"),("11","Laureles Estadio","comuna"),("12","La América","comuna"),
 ("13","San Javier","comuna"),("14","El Poblado","comuna"),("15","Guayabal","comuna"),
 ("16","Belén","comuna"),("50","San Sebastián de Palmitas","corregimiento"),
 ("60","San Cristóbal","corregimiento"),("70","Altavista","corregimiento"),
 ("80","San Antonio de Prado","corregimiento"),("90","Santa Elena","corregimiento")]
CODS = [t[0] for t in TERR]

def norm(s):
    s = unicodedata.normalize("NFD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

NAME2COD = {norm(n): c for c, n, _ in TERR}

# ---------------------------------------------------------------- extraccion
def extraer(xlsx, hoja, fila_datos, ncols_edad, filtro, nombre_cache, col_area, col_anio, col_edad0):
    """Devuelve {anio: [edades]} (area Total) para las filas filtradas. Usa cache CSV en tmp/."""
    cache = os.path.join(TMP, nombre_cache)
    if not os.path.exists(cache):
        import openpyxl
        print("  leyendo", os.path.basename(xlsx), "(una sola vez)...", file=sys.stderr)
        wb = openpyxl.load_workbook(xlsx, read_only=True)
        ws = wb[hoja]
        with open(cache, "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["anio", "area"] + list(range(ncols_edad)))
            for r in ws.iter_rows(min_row=fila_datos, values_only=True):
                if filtro(r):
                    w.writerow([r[col_anio], r[col_area]] + list(r[col_edad0:col_edad0 + ncols_edad]))
        wb.close()
    out = {}
    with open(cache) as f:
        rd = csv.reader(f); next(rd)
        for r in rd:
            if r[1] == "Total":
                out[int(r[0])] = [int(float(x)) for x in r[2:]]
    return out

def grupos(ed):
    lt = sum(ed[:15]); g65 = sum(ed[65:]); tot = sum(ed)
    return {"lt15": lt, "mid": tot - lt - g65, "g65": g65}

def ciudad_y_antioquia():
    H2 = os.path.join(TMP, "hueco2"); H3 = os.path.join(TMP, "hueco3", "dl")
    is_med = lambda r: "05001" in (r[2], r[3])
    r1 = extraer(os.path.join(H2, "DCD-area-sexo-edad-proypoblacion-Mun-1995-2004.xlsx"), "Municipal", 13, 86,
                 is_med, "cache_med_1995_2004.csv", 5, 4, 178)
    r2 = extraer(os.path.join(H2, "DCD-area-sexo-edad-proypoblacion-Mun-2005-2017_VP.xlsx"), "NuevaMpal", 13, 86,
                 is_med, "cache_med_2005_2017.csv", 5, 4, 178)
    r3 = extraer(os.path.join(H2, "PPED-AreaSexoEdadMun-2018-2042_VP.xlsx"), "PobMunicipalxÁreaSexoEdad", 10, 101,
                 lambda r: r[2] == "05001", "cache_med_2018_2042.csv", 5, 4, 211)
    ant = extraer(os.path.join(H3, "PPED-AreaSexoEdadDep-2018-2050_VP.xlsx"), "PobDepartamentalxÁreaSexoEdad", 10, 101,
                  lambda r: r[0] == "05", "cache_antioquia_2018_2050.csv", 3, 2, 209)
    return r1, r2, r3, ant

# ---------------------------------------------------------------- DAP quinquenal
def leer_dap():
    import openpyxl
    wb = openpyxl.load_workbook(os.path.join(TMP, "hueco1", "quinq.xlsx"), read_only=True, data_only=True)
    res = {}
    for hoja in wb.sheetnames:
        if hoja == "Índice" or norm(hoja) == "total medellin":
            continue
        if norm(hoja) not in NAME2COD:
            raise SystemExit("hoja sin mapear: " + hoja)
        rows = list(wb[hoja].iter_rows(values_only=True))
        h = next(i for i, r in enumerate(rows) if r[0] == "Sexo")
        anios = {j: int(v) for j, v in enumerate(rows[h]) if isinstance(v, (int, float)) and 2000 < v < 2100}
        acc = {a: {"lt15": 0, "mid": 0, "g65": 0} for a in anios.values()}
        sexo = None
        for r in rows[h + 1:]:
            if r[0]:
                sexo = str(r[0]).strip()
            g = r[1]
            if g is None or sexo not in ("Hombres", "Mujeres") or str(g).strip().lower().startswith("total"):
                continue
            lb = int(re.match(r"\d+", str(g).strip()).group())
            k = "lt15" if lb < 15 else ("g65" if lb >= 65 else "mid")
            for j, a in anios.items():
                acc[a][k] += int(r[j])
        res[NAME2COD[norm(hoja)]] = acc
    wb.close()
    assert len(res) == 21 and all(sorted(v) == list(range(2018, 2031)) for v in res.values())
    return res

# ---------------------------------------------------------------- serie
def punto(anio, g, estado, fuente):
    lt, mid, g65 = g["lt15"], g["mid"], g["g65"]
    return {"anio": anio, "pob_total": int(lt + mid + g65), "pob_65_mas": int(g65), "pob_menor_15": int(lt),
            "indice": round(100 * g65 / lt, 1), "estado": estado, "fuente": fuente}

def cruce(serie):
    for p in serie:
        if p["indice"] >= 100:
            return p["anio"]
    return None

def reparto_entero(total, pesos):
    """Reparte 'total' entero proporcional a pesos (mayor resto) para que la suma sea exacta."""
    s = sum(pesos)
    cuotas = [total * p / s for p in pesos]
    base = [int(math.floor(c)) for c in cuotas]
    faltan = total - sum(base)
    orden = sorted(range(len(pesos)), key=lambda i: cuotas[i] - base[i], reverse=True)
    for i in orden[:faltan]:
        base[i] += 1
    return base

def construir_serie():
    r1, r2, r3, ant = ciudad_y_antioquia()
    dap = leer_dap()
    city, city_f, city_e = {}, {}, {}
    for a in ANIOS:
        if a <= 2004: city[a] = grupos(r1[a]); city_f[a] = "DANE-RETRO-1995-2004"; city_e[a] = "observado"
        elif a <= 2017: city[a] = grupos(r2[a]); city_f[a] = "DANE-RETRO-2005-2017"; city_e[a] = "observado"
        elif a <= 2042: city[a] = grupos(r3[a]); city_f[a] = "DANE-PPED-2018-2042"; city_e[a] = "observado"
        else:
            g42, a42, ga = grupos(r3[2042]), grupos(ant[2042]), grupos(ant[a])
            city[a] = {k: round(ga[k] * g42[k] / a42[k]) for k in ("lt15", "mid", "g65")}
            city_f[a] = "DANE-PPED-2018-2042+DANE-PROY-DPTO-2050"; city_e[a] = "estimado"
    ciudad = {"codigo": "MED", "nombre": "Medellín",
              "serie": [punto(a, city[a], city_e[a], city_f[a]) for a in ANIOS]}
    ciudad["anio_cruce"] = cruce(ciudad["serie"])
    # conciliacion 2018-2030 (suma de los 21 territorios del DAP vs DANE PPED de la ciudad)
    conc = []
    for a in range(2018, 2031):
        s = {k: sum(dap[c][a][k] for c in CODS) for k in ("lt15", "mid", "g65")}
        st, ct = sum(s.values()), sum(city[a].values())
        conc.append((a, st, ct, 100 * (st - ct) / ct,
                     100 * (s["g65"] - city[a]["g65"]) / city[a]["g65"],
                     100 * (s["lt15"] - city[a]["lt15"]) / city[a]["lt15"]))
    # metodo B: fuera de 2018-2030, ciudad(t) x participacion de la comuna en el ancla
    est = {c: {} for c in CODS}
    for a in ANIOS:
        if 2018 <= a <= 2030:
            continue
        anc = 2018 if a < 2018 else 2030
        for k in ("lt15", "mid", "g65"):
            rep = reparto_entero(city[a][k], [dap[c][anc][k] for c in CODS])
            for i, c in enumerate(CODS):
                est[c].setdefault(a, {})[k] = rep[i]
    territorios = []
    for c, n, tipo in TERR:
        serie = []
        for a in ANIOS:
            if 2018 <= a <= 2030:
                serie.append(punto(a, dap[c][a], "observado", "DAP-PROY-COMUNA-QUINQ-2018-2030"))
            else:
                serie.append(punto(a, est[c][a], "estimado", "DAP-PROY-COMUNA-QUINQ-2018-2030+" + city_f[a]))
        territorios.append({"codigo": c, "nombre": n, "tipo": tipo, "anio_cruce": cruce(serie), "serie": serie})
    out = {"version": 1, "generado": datetime.date.today().isoformat(), "metodo": "A",
           "anios": ANIOS, "ciudad": ciudad, "territorios": territorios}
    return out, conc

# ---------------------------------------------------------------- geo
def cargar_comunas():
    g = json.load(open(os.path.join(VR, "geo", "comunas.geojson")))
    res = {f["properties"]["CODIGO"]: f["geometry"] for f in g["features"]
           if f["properties"]["CODIGO"] not in ("SN01", "SN02")}
    assert sorted(res) == sorted(CODS), sorted(res)
    return res

def anillo_cw(ring):
    s = sum(ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1] for i in range(len(ring) - 1))
    return s < 0  # area con signo negativa = horario (lat hacia arriba)

def redondear(c):
    if isinstance(c[0], (int, float)):
        return [round(c[0], 5), round(c[1], 5)]
    return [redondear(x) for x in c]

def texto_geo(geoms):
    """geoms: {codigo: shapely geom}. Exterior horario (d3), 5 decimales, solo codigo/nombre/tipo."""
    from shapely.geometry import mapping
    from shapely.geometry.polygon import orient
    info = {c: (n, t) for c, n, t in TERR}
    feats = []
    for c in CODS:
        g = geoms[c]
        polys = [g] if g.geom_type == "Polygon" else list(g.geoms)
        pol = [orient(p, sign=-1.0) for p in polys]
        if len(pol) == 1:
            geom = {"type": "Polygon", "coordinates": redondear(mapping(pol[0])["coordinates"])}
        else:
            geom = {"type": "MultiPolygon", "coordinates": [redondear(mapping(p)["coordinates"]) for p in pol]}
        feats.append({"type": "Feature", "properties": {"codigo": c, "nombre": info[c][0], "tipo": info[c][1]},
                      "geometry": geom})
    return json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":"))

def construir_geo():
    import shapely
    from shapely.geometry import shape
    orig = {c: shape(g) for c, g in cargar_comunas().items()}
    for tol in (0.0001, 0.00015, 0.0002, 0.0003, 0.0004, 0.0006, 0.0008, 0.001):
        try:  # simplifica la cobertura completa: los limites compartidos no dejan huecos ni traslapes
            simp = shapely.coverage_simplify([orig[c] for c in CODS], tol)
            geoms = dict(zip(CODS, simp)); metodo = "shapely.coverage_simplify"
        except Exception:
            geoms = {c: orig[c].simplify(tol, preserve_topology=True) for c in CODS}; metodo = "shapely.simplify"
        txt = texto_geo(geoms)
        if len(txt.encode("utf-8")) < 140_000:
            break
    open(os.path.join(DATA, "comunas.geo.json"), "w", encoding="utf-8").write(txt)
    return "%s tol=%s" % (metodo, tol)

def verificar_giro():
    d = json.load(open(os.path.join(DATA, "comunas.geo.json")))
    assert len(d["features"]) == 21
    from shapely.geometry import shape
    for f in d["features"]:
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for p in polys:
            assert anillo_cw(p[0]), "anillo exterior no horario en " + f["properties"]["codigo"]
            for h in p[1:]:
                assert not anillo_cw(h)
        assert shape(g).is_valid, "geometria invalida " + f["properties"]["codigo"]

# ---------------------------------------------------------------- fichas
def dato(valor, unidad, fuente, vigencia, estado="observado"):
    if valor is None:
        return {"valor": None, "unidad": unidad, "fuente": "SIN-DATO", "vigencia": "", "estado": "observado"}
    return {"valor": valor, "unidad": unidad, "fuente": fuente, "vigencia": vigencia, "estado": estado}

def construir_fichas():
    from shapely.geometry import shape, Point
    dem = json.load(open(os.path.join(VR, "lago", "demografia.json")))
    ter = json.load(open(os.path.join(VR, "lago", "territorio.json")))
    dt = {x["codigo"]: x for x in dem["listas"]["territorios"]}
    tt = {x["codigo"]: x for x in ter["listas"]["territorios"]}
    pobdap = {norm(x["nombre"]): x["valor"] for x in dem["listas"]["poblacion_dap_por_territorio"]}
    hog = {norm(x["nombre"]): x["valor"] for x in dem["listas"]["hogares_por_territorio"]}
    polys = {c: shape(g) for c, g in cargar_comunas().items()}
    cap = os.path.join(VR, "geo", "capas")

    def contar(path, filtro):
        cnt = {c: 0 for c in CODS}; fuera = 0
        for f in json.load(open(path))["features"]:
            if not filtro(f["properties"]):
                continue
            pt = Point(f["geometry"]["coordinates"][:2])
            for c in CODS:
                if polys[c].contains(pt):
                    cnt[c] += 1; break
            else:
                fuera += 1
        return cnt, fuera

    eq = os.path.join(cap, "servicios_equipamientos.geojson")
    salud, f1 = contar(eq, lambda p: p.get("componente") == "Equipamiento de Salud")
    asis, f2 = contar(eq, lambda p: p.get("componente") == "Equipamiento de Asistencia Social")
    metro, f3 = contar(os.path.join(cap, "movilidad_metro_estaciones.geojson"),
                       lambda p: p.get("sistema") in ("Metro", "Cable", "C", "T"))

    def ultimo(serie):
        if not serie:
            return None, None
        a = max(serie, key=int); return serie[a], a

    fichas = {}
    for c, n, _ in TERR:
        v = dt[c]["valores"]; vt = tt[c]["valores"]; k = norm(n)
        pph = round(pobdap[k] / hog[k], 2) if k in pobdap and k in hog else None
        est = {i: (v.get("estrato_%d" % i) or {}).get("2026") for i in range(1, 7)}
        estp = max(est, key=lambda i: est[i] if est[i] is not None else -1) if any(x is not None for x in est.values()) else None
        im, aim = ultimo(v.get("imcv")); po, apo = ultimo(v.get("pobreza_multidimensional"))
        am = (vt.get("pct_amenaza_alta") or {}).get("2026")
        poteq = "capa vigente del POT (Acuerdo 48 de 2014), capas al 2026"
        fichas[c] = {
            "nombre": n,
            "personas_por_hogar": dato(pph, "personas", "MMD-DEMOGRAFIA",
                                       "2026 (DAP, proyecciones 2018–2030: población ÷ hogares)", "estimado"),
            "estrato_predominante": dato(estp, "estrato", "MMD-DEMOGRAFIA",
                                         "estrato con más manzanas, base catastral consultada el 2026-10-24", "estimado"),
            "imcv": dato(im, "puntos", "MMD-DEMOGRAFIA", "%s (ECV, Alcaldía de Medellín)" % aim),
            "pobreza_multidimensional": dato(po, "%", "MMD-DEMOGRAFIA", "%s (ECV, Alcaldía de Medellín)" % apo),
            "equipamientos_salud": dato(salud[c], "equipamientos", "MMD-EQUIPAMIENTOS", poteq),
            "equipamientos_asistencia_social": dato(asis[c], "equipamientos", "MMD-EQUIPAMIENTOS", poteq),
            "estaciones_metro": dato(metro[c], "estaciones", "MMD-METRO", "2026 (Metro, cable y tranvía; sin Metroplús)"),
            "pct_area_amenaza_alta": dato(am, "%", "MMD-TERRITORIO",
                                          "POT (Acuerdo 48 de 2014), capas actualizadas al 17 de julio de 2026"),
        }
    json.dump({"version": 1, "territorios": fichas}, open(os.path.join(DATA, "fichas.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    return {"salud": f1, "asistencia": f2, "metro": f3}, fichas

# ---------------------------------------------------------------- main
def sin_nan(o):
    if isinstance(o, float):
        assert math.isfinite(o)
    elif isinstance(o, dict):
        [sin_nan(v) for v in o.values()]
    elif isinstance(o, list):
        [sin_nan(v) for v in o]

def main():
    os.makedirs(DATA, exist_ok=True)
    serie, conc = construir_serie()
    sin_nan(serie)
    json.dump(serie, open(os.path.join(DATA, "serie.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    usado = construir_geo(); verificar_giro()
    fuera, fichas = construir_fichas(); sin_nan(fichas)
    assert serie["anios"] == ANIOS and len(serie["territorios"]) == 21
    assert all(len(t["serie"]) == 51 for t in serie["territorios"]) and len(serie["ciudad"]["serie"]) == 51
    t = {p["anio"]: p["pob_total"] for p in serie["ciudad"]["serie"]}
    assert abs(t[2005] - 2046341) / 2046341 < 0.01 and abs(t[2018] - 2427133) / 2427133 < 0.01
    print("tamanos (bytes):", {f: os.path.getsize(os.path.join(DATA, f)) for f in ("serie.json", "fichas.json", "comunas.geo.json")})
    print("geo:", usado, "| puntos fuera de los 21 territorios:", fuera)
    print("cruce ciudad:", serie["ciudad"]["anio_cruce"])
    cr = sorted(serie["territorios"], key=lambda x: (x["anio_cruce"] is None, x["anio_cruce"] or 0, x["codigo"]))
    print("primeras:", [(x["nombre"], x["anio_cruce"]) for x in cr[:3]])
    print("ultimas:", [(x["nombre"], x["anio_cruce"]) for x in cr[-3:]])
    print("conciliacion (anio, suma21, ciudad, dif% total, dif% 65+, dif% <15):")
    for r in conc:
        print("  %d %d %d %+.2f %+.2f %+.2f" % r)
    print("dif max total %.2f%% | 65+ %.2f%% | <15 %.2f%%" % (
        max(abs(r[3]) for r in conc), max(abs(r[4]) for r in conc), max(abs(r[5]) for r in conc)))
    print("fichas sin dato:", [(c, k) for c, f in fichas.items() for k, v in f.items() if isinstance(v, dict) and v["valor"] is None])

if __name__ == "__main__":
    main()
