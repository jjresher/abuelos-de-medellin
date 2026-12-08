"""Verifica data/personajes.json contra docs/contrato-datos.md §4, fichas.json y serie.json.
Uso: tmp/venv/bin/python -I scripts/verificar_personajes.py [raiz]
Solo lee. Imprime OK/FALLA y la información de nombres repetidos entre comunas.
"""
import json, os, re, sys, unicodedata
from collections import defaultdict

RAIZ = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
def cargar(r):
    def no(c): raise ValueError(c)
    with open(os.path.join(RAIZ, r), encoding="utf-8") as f:
        return json.load(f, parse_constant=no)

RES, INFO = [], []
def reg(ok, msg): RES.append(("OK" if ok else "FALLA", msg))

TERR = ["01","02","03","04","05","06","07","08","09","10","11","12","13","14","15","16","50","60","70","80","90"]
DECADAS = ["2000","2010","2020","2030","2040","2050"]
CAMPOS = {"nombre","edad","sexo","vive_con","de_que_vive","salud_cerca","como_se_mueve","un_dia","frase","datos_usados"}
TEXTOS = ["nombre","vive_con","de_que_vive","salud_cerca","como_se_mueve","un_dia","frase"]

def norm(s): return unicodedata.normalize("NFKD", s.lower()).encode("ascii","ignore").decode()
TOPO = re.compile(r"\b(loma|lomas|escala|escalas|pendiente|pendientes|ladera|laderas)\b")
PLANO = re.compile(r"\b(plano|plana|planos|planas)\b")

fichas = cargar("data/fichas.json")["territorios"]
serie = cargar("data/serie.json")
claves_validas = set()
for t in fichas.values(): claves_validas |= set(t.keys())
claves_validas |= set(serie["ciudad"]["serie"][0].keys())
for t in serie["territorios"]: claves_validas |= set(t["serie"][0].keys())
claves_validas |= {"anio_cruce","pob_total","pob_65_mas","pob_menor_15","indice"}

p = cargar("data/personajes.json")
reg(p["decadas"] == [2000,2010,2020,2030,2040,2050], "personajes.json: decadas 2000..2050")
reg(set(p["territorios"]) == set(TERR), f"personajes.json: 21 territorios con códigos del contrato (hay {len(p['territorios'])})")
reg(all(set(p["territorios"][c]) == set(DECADAS) for c in TERR), "personajes.json: cada territorio tiene claves '2000'..'2050' (6 décadas)")
reg(len(TERR)*len(DECADAS) == 126, "personajes.json: 21 × 6 = 126 personajes")

esquema_mal, edad_mal, sexo_mal, frase_mal, dato_mal, topo_mal, plano_mal, rep_mal, un_dia_mal = ([] for _ in range(9))
nombres = defaultdict(list)  # nombre -> [(comuna, decada)]
for c in TERR:
    amen = fichas[c]["pct_area_amenaza_alta"]["valor"]
    for d in DECADAS:
        q = p["territorios"][c][d]
        tag = f"{c}/{d}"
        if set(q) != CAMPOS or any(not isinstance(q[k], str) or not q[k].strip() for k in TEXTOS):
            esquema_mal.append(tag); continue
        if not isinstance(q["edad"], int) or not 65 <= q["edad"] <= 92: edad_mal.append((tag, q["edad"]))
        if q["sexo"] not in ("mujer","hombre"): sexo_mal.append((tag, q["sexo"]))
        n = len(q["frase"].split())
        if n > 15: frase_mal.append((tag, n))
        if not isinstance(q["datos_usados"], list) or not q["datos_usados"]:
            dato_mal.append((tag, "vacío")); continue
        for k in q["datos_usados"]:
            if k not in claves_validas: dato_mal.append((tag, k))
        texto = " ".join(q[k] for k in TEXTOS)
        t_norm = norm(texto)
        if TOPO.search(t_norm):
            if not (amen is not None and amen >= 10):
                topo_mal.append((tag, amen))
            if "pct_area_amenaza_alta" not in q["datos_usados"]:
                topo_mal.append((tag, "sin pct_area_amenaza_alta en datos_usados"))
        if PLANO.search(t_norm): plano_mal.append(tag)
        if len(re.findall(r"[.!?]", q["un_dia"].rstrip(". "))) > 0 and len(re.split(r"(?<=[.!?])\s+", q["un_dia"].strip())) > 1:
            un_dia_mal.append(tag)
        nombres[q["nombre"]].append((c, d))

reg(not esquema_mal, f"personajes.json: esquema completo y textos no vacíos {esquema_mal[:5]}")
reg(not edad_mal, f"personajes.json: edad entera 65–92 {edad_mal[:5]}")
reg(not sexo_mal, f"personajes.json: sexo mujer|hombre {sexo_mal[:5]}")
reg(not frase_mal, f"personajes.json: frase ≤15 palabras {frase_mal[:5]}")
reg(not dato_mal, f"personajes.json: datos_usados existen en fichas.json o serie.json {dato_mal[:5]}")
reg(not topo_mal, f"personajes.json: loma/escala/pendiente/ladera solo con comuna amenaza ≥10 y dato en datos_usados {topo_mal[:5]}")
reg(not plano_mal, f"personajes.json: sin 'plano/plana' {plano_mal[:5]}")
reg(not un_dia_mal, f"personajes.json: un_dia es una frase {un_dia_mal[:5]}")

# nombres repetidos en una misma comuna = FALLA; entre comunas = información
rep_misma, rep_entre = [], []
for nom, apar in nombres.items():
    comunas = defaultdict(list)
    for c, d in apar: comunas[c].append(d)
    for c, ds in comunas.items():
        if len(ds) > 1: rep_misma.append((nom, c, ds))
    if len(comunas) > 1: rep_entre.append((nom, sorted(comunas)))
reg(not rep_misma, f"personajes.json: sin nombres repetidos dentro de una misma comuna {rep_misma[:5]}")
INFO.append(f"nombres repetidos entre comunas distintas (información): {len(rep_entre)}")
for nom, cs in rep_entre: INFO.append(f"  {nom}: comunas {cs}")

for r in RES: print(f"{r[0]}: {r[1]}")
for i in INFO: print(i)
print(f"TOTAL OK={sum(1 for e,_ in RES if e=='OK')} FALLA={sum(1 for e,_ in RES if e=='FALLA')}")
