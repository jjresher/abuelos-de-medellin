"""Genera data/personajes.json con Fable 5.2 (una llamada por territorio, 6 décadas por llamada).

Uso (desde la raíz del proyecto):
    tmp/venv/bin/python -I scripts/generar_personajes.py --solo 01,14   # prueba -> tmp/personajes_prueba.json
    tmp/venv/bin/python -I scripts/generar_personajes.py                # los 21 -> data/personajes.json

La llave se carga de .env.local con python-dotenv y se lee de os.environ. Nunca se imprime.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
from datetime import date
from pathlib import Path

from anthropic import APIError, AsyncAnthropic
from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parents[1]
MODELO = "claude-fable-5-2"
DECADAS = [2000, 2010, 2020, 2030, 2040, 2050]
PARALELO = 5
REINTENTOS = 2  # reintentos extra si el JSON no es válido
MAX_TOKENS = 16000  # el modelo razona antes de responder; deja margen

# USD por millón de tokens (LEEME.md §4). La escritura de caché no está en la tabla:
# se asume 1,25 × entrada, que es la tarifa habitual de la API.
PRECIO = {"entrada": 8.0, "salida": 40.0, "cache_lectura": 0.20, "cache_escritura": 10.0}

CLAVES_FICHA = [
    "personas_por_hogar", "estrato_predominante", "imcv", "pobreza_multidimensional",
    "equipamientos_salud", "equipamientos_asistencia_social", "estaciones_metro", "pct_area_amenaza_alta",
]
CLAVES_SERIE = ["pob_total", "pob_65_mas", "pob_menor_15", "indice", "anio_cruce"]
CAMPOS_TEXTO = ["nombre", "vive_con", "de_que_vive", "salud_cerca", "como_se_mueve", "un_dia", "frase"]

# Regla 3 del prompt: la pendiente solo se apoya en pct_area_amenaza_alta (>= 10 % permite lomas/escalas).
UMBRAL_LADERA = 10.0
RE_PLANO = re.compile(r"\b(plan[oa]s?|planit[oa]s?)\b")
RE_LADERA = re.compile(r"\b(lomas?|laderas?|escalas|escalinatas?|empinad\w*)\b")

INICIALES = list("ABCDEFGHIJLMNOPRSTVY")  # 20 letras; 6 seguidas por territorio
PATRONES_SEXO = ["MHMMHM", "HMHMHM"]


# ---------------------------------------------------------------- datos
def cargar():
    serie = json.loads((RAIZ / "data/serie.json").read_text(encoding="utf-8"))
    fichas = json.loads((RAIZ / "data/fichas.json").read_text(encoding="utf-8"))
    return serie, fichas


def punto(t, anio):
    return next(p for p in t["serie"] if p["anio"] == anio)


def miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def contexto_ciudad(serie, fichas) -> str:
    """Tabla de los 21 territorios (parte común y cacheada del system prompt)."""
    v = lambda f, k: (f[k]["valor"] if f.get(k) and f[k]["valor"] is not None else "s.d.")
    filas = [
        "| codigo | nombre | tipo | estrato | pobreza_multidim % | imcv | personas_por_hogar | amenaza_alta % "
        "| salud | asist_social | estaciones | indice 2000 | indice 2020 | indice 2050 | anio_cruce |",
        "|---" * 15 + "|",
    ]
    for t in serie["territorios"]:
        f = fichas["territorios"][t["codigo"]]
        filas.append(
            f"| {t['codigo']} | {t['nombre']} | {t['tipo']} | {v(f,'estrato_predominante')} "
            f"| {v(f,'pobreza_multidimensional')} | {v(f,'imcv')} | {v(f,'personas_por_hogar')} "
            f"| {v(f,'pct_area_amenaza_alta')} | {v(f,'equipamientos_salud')} "
            f"| {v(f,'equipamientos_asistencia_social')} | {v(f,'estaciones_metro')} "
            f"| {punto(t,2000)['indice']} | {punto(t,2020)['indice']} | {punto(t,2050)['indice']} "
            f"| {t['anio_cruce'] if t['anio_cruce'] else 'no antes de 2050'} |"
        )
    c = serie["ciudad"]
    ciudad = " · ".join(
        f"{a}: {miles(punto(c,a)['pob_65_mas'])} de 65+ / {miles(punto(c,a)['pob_menor_15'])} menores de 15 "
        f"(índice {punto(c,a)['indice']}, {punto(c,a)['estado']})"
        for a in DECADAS
    )
    return (
        "## Contexto de la ciudad\n\n"
        f"Medellín (toda la ciudad), por década: {ciudad}. Año en que la ciudad tiene más personas de 65+ "
        f"que menores de 15: {c['anio_cruce']}.\n\n"
        "Índice de envejecimiento = 100 × población de 65 y más / población menor de 15. "
        "Las cifras de población de 2018–2030 por territorio son `observado`; antes de 2018 y después de 2030 "
        "son `estimado` (cada territorio conserva su peso de 2018 o de 2030 y se mueve con la ciudad). "
        "En la ficha, `estrato_predominante` y `personas_por_hogar` son cálculos propios (`estimado`); "
        "`imcv` y `pobreza_multidimensional` son de la Encuesta de Calidad de Vida 2024; equipamientos, "
        "estaciones y amenaza son capas vigentes del POT y del Metro.\n\n"
        "### Los 21 territorios (s.d. = sin dato)\n\n" + "\n".join(filas)
    )


def datos_territorio(t, f) -> dict:
    ficha = {}
    for k in CLAVES_FICHA:
        d = f.get(k)
        if d and d.get("valor") is not None:
            ficha[k] = {x: d[x] for x in ("valor", "unidad", "vigencia", "estado")}
    poblacion = {
        str(a): {k: punto(t, a)[k] for k in ("pob_total", "pob_65_mas", "pob_menor_15", "indice", "estado")}
        for a in DECADAS
    }
    return {"codigo": t["codigo"], "nombre": t["nombre"], "tipo": t["tipo"],
            "anio_cruce": t["anio_cruce"], "ficha": ficha, "poblacion_por_decada": poblacion}


def pauta(indice: int) -> dict:
    patron = PATRONES_SEXO[indice % 2]
    rot = indice % len(patron)
    patron = patron[rot:] + patron[:rot]
    return {
        str(d): {
            "sexo": "mujer" if patron[j] == "M" else "hombre",
            "inicial_del_nombre": INICIALES[(indice * 6 + j) % len(INICIALES)],
        }
        for j, d in enumerate(DECADAS)
    }


def mensaje_usuario(datos: dict, pauta_: dict) -> str:
    return (
        f"Territorio: {datos['nombre']} ({datos['tipo']}, código {datos['codigo']}).\n\n"
        "Datos del territorio (JSON):\n"
        f"{json.dumps(datos, ensure_ascii=False)}\n\n"
        "Pauta de variedad (obligatoria; sirve para que los 21 territorios no se parezcan):\n"
        f"{json.dumps(pauta_, ensure_ascii=False)}\n\n"
        "Devuelve solo el objeto JSON con los 6 personajes, uno por década."
    )


# ---------------------------------------------------------------- validación
def extraer_json(texto: str):
    texto = texto.strip()
    texto = re.sub(r"^```(?:json)?\s*|\s*```$", "", texto)
    i, j = texto.find("{"), texto.rfind("}")
    if i < 0 or j < 0:
        raise ValueError("no hay objeto JSON en la respuesta")
    return json.loads(texto[i : j + 1])


def validar(obj, datos: dict, pauta_: dict) -> list[str]:
    errores = []
    if not isinstance(obj, dict):
        return ["la raíz no es un objeto"]
    validas = set(datos["ficha"]) | set(CLAVES_SERIE)
    if datos["anio_cruce"] is None:
        validas.discard("anio_cruce")
    amenaza = datos["ficha"].get("pct_area_amenaza_alta", {}).get("valor")
    nombres, pilas = set(), set()
    for d in DECADAS:
        p = obj.get(str(d))
        if not isinstance(p, dict):
            errores.append(f"{d}: falta")
            continue
        for c in CAMPOS_TEXTO:
            if not isinstance(p.get(c), str) or not p[c].strip():
                errores.append(f"{d}: campo {c} vacío o ausente")
        if not isinstance(p.get("edad"), int) or not 65 <= p["edad"] <= 92:
            errores.append(f"{d}: edad fuera de 65–92")
        if p.get("sexo") not in ("mujer", "hombre"):
            errores.append(f"{d}: sexo inválido")
        elif p["sexo"] != pauta_[str(d)]["sexo"]:
            errores.append(f"{d}: no sigue la pauta de sexo")
        frase = p.get("frase") or ""
        if len(frase.split()) > 15:
            errores.append(f"{d}: frase de más de 15 palabras")
        if len(re.findall(r"[.!?…](?:\s|$)", (p.get("un_dia") or "").strip())) > 1:
            errores.append(f"{d}: un_dia tiene más de una frase")
        du = p.get("datos_usados")
        if not isinstance(du, list) or not du or any(k not in validas for k in du):
            errores.append(f"{d}: datos_usados inválido ({du})")
        nombre = (p.get("nombre") or "").strip().lower()
        pila = nombre.split()[0] if nombre else ""
        if nombre in nombres or (pila and pila in pilas):
            errores.append(f"{d}: nombre repetido en el territorio ({p.get('nombre')})")
        nombres.add(nombre)
        pilas.add(pila)
        texto = " ".join(str(p.get(c) or "") for c in CAMPOS_TEXTO[1:]).lower()
        if RE_PLANO.search(texto):
            errores.append(f"{d}: afirma que el terreno es plano (regla 3)")
        if RE_LADERA.search(texto):
            if amenaza is None or amenaza < UMBRAL_LADERA:
                errores.append(f"{d}: menciona loma/escalas con amenaza {amenaza} < {UMBRAL_LADERA} (regla 3)")
            elif isinstance(du, list) and "pct_area_amenaza_alta" not in du:
                errores.append(f"{d}: menciona loma/escalas sin pct_area_amenaza_alta en datos_usados")
        extras = set(p) - set(CAMPOS_TEXTO) - {"edad", "sexo", "datos_usados"}
        if extras:
            errores.append(f"{d}: claves de más {sorted(extras)}")
    return errores


def normalizar(obj) -> dict:
    orden = ["nombre", "edad", "sexo", "vive_con", "de_que_vive", "salud_cerca",
             "como_se_mueve", "un_dia", "frase", "datos_usados"]
    return {str(d): {k: obj[str(d)][k] for k in orden} for d in DECADAS}


# ---------------------------------------------------------------- llamadas
USO = {"input_tokens": 0, "output_tokens": 0, "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0}


def sumar_uso(u):
    for k in USO:
        USO[k] += getattr(u, k, 0) or 0


PERSONAJE_SCHEMA = {
    "type": "object",
    "properties": {
        "decada": {"type": "integer", "enum": DECADAS},
        "nombre": {"type": "string"},
        "edad": {"type": "integer", "description": "Entre 65 y 92."},
        "sexo": {"type": "string", "enum": ["mujer", "hombre"]},
        "vive_con": {"type": "string"},
        "de_que_vive": {"type": "string"},
        "salud_cerca": {"type": "string"},
        "como_se_mueve": {"type": "string"},
        "un_dia": {"type": "string", "description": "Una sola frase."},
        "frase": {"type": "string", "description": "Máximo 15 palabras, en primera persona."},
        "datos_usados": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["decada", "nombre", "edad", "sexo", "vive_con", "de_que_vive", "salud_cerca",
                 "como_se_mueve", "un_dia", "frase", "datos_usados"],
    "additionalProperties": False,
}
# Salida estructurada (output_config.format): la API garantiza JSON válido con este esquema.
# (Este modelo no admite tool_choice forzado.)
# Va como lista de 6 (un solo esquema de personaje): con 6 claves la gramática compilada es demasiado grande.
SALIDA_SCHEMA = {
    "type": "object",
    "properties": {"personajes": {"type": "array", "items": PERSONAJE_SCHEMA}},
    "required": ["personajes"],
    "additionalProperties": False,
}


def por_decada(obj):
    """Convierte {"personajes": [...]} en {"2000": {...}, ...}; deja pasar el formato por claves."""
    if isinstance(obj, dict) and isinstance(obj.get("personajes"), list):
        salida = {}
        for p in obj["personajes"]:
            if isinstance(p, dict) and "decada" in p:
                salida[str(p["decada"])] = {k: v for k, v in p.items() if k != "decada"}
        return salida
    return obj


async def generar_territorio(cliente, system, datos, pauta_, sem):
    async with sem:
        base = mensaje_usuario(datos, pauta_)
        nota = ""
        for intento in range(1 + REINTENTOS):
            try:
                r = await cliente.messages.create(
                    model=MODELO, max_tokens=MAX_TOKENS, system=system,
                    output_config={"format": {"type": "json_schema", "schema": SALIDA_SCHEMA}},
                    messages=[{"role": "user", "content": base + nota}],
                )
            except APIError as e:
                print(f"  {datos['codigo']} {datos['nombre']}: error de API en intento {intento + 1}: "
                      f"{type(e).__name__} {getattr(e, 'status_code', '')}", flush=True)
                continue
            sumar_uso(r.usage)
            try:
                obj = por_decada(extraer_json("".join(b.text for b in r.content if b.type == "text")))
                errores = validar(obj, datos, pauta_)
            except (ValueError, json.JSONDecodeError) as e:
                errores = [f"JSON inválido: {e}"]
            if r.stop_reason == "max_tokens":
                errores.insert(0, "respuesta cortada por max_tokens")
            if not errores:
                print(f"  {datos['codigo']} {datos['nombre']}: ok (intento {intento + 1})", flush=True)
                return datos["codigo"], normalizar(obj)
            resumen = "; ".join(errores[:6])
            print(f"  {datos['codigo']} {datos['nombre']}: intento {intento + 1} inválido "
                  f"(stop={r.stop_reason}) -> {resumen}", flush=True)
            # Reintento: mismo system (sigue en caché) y el mensaje con los errores del intento anterior.
            nota = ("\n\nOJO: un intento anterior no cumplió las reglas por esto: " + resumen
                    + ". Corrígelo y entrega las 6 décadas completas.")
        print(f"  {datos['codigo']} {datos['nombre']}: FALLÓ tras {1 + REINTENTOS} intentos", flush=True)
        return datos["codigo"], None


async def principal(args):
    load_dotenv(RAIZ / ".env.local")
    if not os.environ.get("ANTHROPIC_API_KEY"):
        sys.exit("Falta ANTHROPIC_API_KEY en el entorno (.env.local).")
    cliente = AsyncAnthropic(api_key=os.environ["ANTHROPIC_API_KEY"], max_retries=3)

    serie, fichas = cargar()
    plantilla = (RAIZ / "prompts/generar-personaje.md").read_text(encoding="utf-8")
    system = [{
        "type": "text",
        "text": plantilla.strip() + "\n\n" + contexto_ciudad(serie, fichas),
        "cache_control": {"type": "ephemeral"},
    }]

    territorios = serie["territorios"]
    indices = {t["codigo"]: i for i, t in enumerate(territorios)}
    if args.solo:
        pedidos = [c.strip() for c in args.solo.split(",") if c.strip()]
        faltan = [c for c in pedidos if c not in indices]
        if faltan:
            sys.exit(f"Códigos desconocidos: {faltan}")
        territorios = [t for t in territorios if t["codigo"] in pedidos]

    trabajos = [
        (datos_territorio(t, fichas["territorios"][t["codigo"]]), pauta(indices[t["codigo"]]))
        for t in territorios
    ]
    sem = asyncio.Semaphore(PARALELO)
    print(f"Generando {len(trabajos)} territorio(s) con {MODELO}...", flush=True)

    # La primera llamada va sola para escribir la caché; las demás la leen (hasta 5 en paralelo).
    resultados = [await generar_territorio(cliente, system, *trabajos[0], sem)]
    resultados += await asyncio.gather(*(generar_territorio(cliente, system, d, p, sem) for d, p in trabajos[1:]))

    ok = {c: r for c, r in sorted(resultados) if r is not None}
    fallidos = [c for c, r in resultados if r is None]
    salida = {
        "version": 1, "modelo": MODELO, "generado": date.today().isoformat(),
        "decadas": DECADAS, "territorios": ok,
    }
    if args.solo:
        destino = RAIZ / "tmp/personajes_prueba.json"
    elif fallidos:
        destino = RAIZ / "tmp/personajes_parcial.json"
        print(f"Hubo fallos ({fallidos}); NO se escribe data/personajes.json.")
    else:
        destino = RAIZ / "data/personajes.json"
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(salida, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    n = sum(len(v) for v in ok.values())
    costo = (USO["input_tokens"] * PRECIO["entrada"] + USO["output_tokens"] * PRECIO["salida"]
             + USO["cache_read_input_tokens"] * PRECIO["cache_lectura"]
             + USO["cache_creation_input_tokens"] * PRECIO["cache_escritura"]) / 1e6
    print(f"\nPersonajes: {n} de {len(trabajos) * 6} · fallidos: {fallidos or 'ninguno'}")
    print(f"Archivo: {destino.relative_to(RAIZ)}")
    print(f"Tokens · entrada: {USO['input_tokens']:,} · salida: {USO['output_tokens']:,} · "
          f"caché escrita: {USO['cache_creation_input_tokens']:,} · caché leída: {USO['cache_read_input_tokens']:,}")
    print(f"Costo estimado: US${costo:.4f} (entrada $8/M, salida $40/M, caché leída $0,20/M, "
          f"caché escrita $10/M supuesto)")
    return 0 if not fallidos else 1


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--solo", help="códigos separados por coma, p. ej. 01,14 (prueba: escribe en tmp/)")
    sys.exit(asyncio.run(principal(ap.parse_args())))
