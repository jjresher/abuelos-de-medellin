# Contrato de datos — Medellín 2040 · versión 1

Este archivo lo escribe el orquestador. Ningún agente lo edita, salvo en la sección **Changelog** (al final) para proponer cambios. Todos los JSON van en UTF-8, con claves en `snake_case` y sin `NaN` ni `Infinity`.

## 0. Convenciones comunes

### Territorios (21)
| codigo | nombre | tipo |
|---|---|---|
| `01` | Popular | comuna |
| `02` | Santa Cruz | comuna |
| `03` | Manrique | comuna |
| `04` | Aranjuez | comuna |
| `05` | Castilla | comuna |
| `06` | Doce de Octubre | comuna |
| `07` | Robledo | comuna |
| `08` | Villa Hermosa | comuna |
| `09` | Buenos Aires | comuna |
| `10` | La Candelaria | comuna |
| `11` | Laureles Estadio | comuna |
| `12` | La América | comuna |
| `13` | San Javier | comuna |
| `14` | El Poblado | comuna |
| `15` | Guayabal | comuna |
| `16` | Belén | comuna |
| `50` | San Sebastián de Palmitas | corregimiento |
| `60` | San Cristóbal | corregimiento |
| `70` | Altavista | corregimiento |
| `80` | San Antonio de Prado | corregimiento |
| `90` | Santa Elena | corregimiento |

- `codigo` siempre es un **string de 2 caracteres**. La ciudad completa es `"MED"`.
- `nombre` va **sin** el prefijo "Corregimiento de" (en el GeoJSON de origen viene con él y hay que quitarlo).
- En el GeoJSON de origen (`vendor-ref/public/data/geo/comunas.geojson`) hay 23 features. **Se excluyen `SN01` y `SN02`**, que no son territorios con nombre.

### Fuentes y estado
- Cada fuente tiene un **ID estable** en MAYÚSCULAS con guiones (p. ej. `DANE-PPED-2018`), declarado en `docs/fuentes.md`. Ningún JSON usa un ID que no esté ahí.
- Si un valor combina fuentes, `fuente` las une con `+` en orden de peso. Ejemplo: `"ECV-2019+DANE-PPED-2018"`.
- `estado` ∈ `"observado" | "interpolado" | "estimado"`:
  - `observado`: el valor viene tal cual de la fuente (se admite sumar grupos de edad).
  - `interpolado`: es una interpolación lineal entre dos años observados de la misma serie.
  - `estimado`: es una extrapolación, el método B o cualquier modelo. **La interfaz lo rotula siempre.**

### Índice de envejecimiento
`indice = round(100 * pob_65_mas / pob_menor_15, 1)`. `anio_cruce` es el **primer año** en que `indice >= 100`, o `null` si no ocurre antes de 2050. Siempre se calcula desde la serie y nunca se escribe a mano.

---

## 1. `data/serie.json`
Lo escribe `ingeniero-datos` y lo leen `frontend-mapa` y `disenador-personajes`.

```jsonc
{
  "version": 1,
  "generado": "2026-12-02",                 // fecha ISO de generación
  "metodo": "A" | "B",                      // método por comuna (ver ingeniero-datos)
  "anios": [2000, 2001, ..., 2050],         // 51 años, ordenados
  "ciudad": {
    "codigo": "MED",
    "nombre": "Medellín",
    "anio_cruce": 2031 | null,
    "serie": [ Punto × 51 ]
  },
  "territorios": [                          // 21 elementos, ordenados por codigo
    {
      "codigo": "01",
      "nombre": "Popular",
      "tipo": "comuna" | "corregimiento",
      "anio_cruce": 2044 | null,
      "serie": [ Punto × 51 ]
    }
  ]
}
```
**Punto:** `{ "anio": int, "pob_total": int, "pob_65_mas": int, "pob_menor_15": int, "indice": float(1 decimal), "estado": string, "fuente": string }`

Ejemplo (3 líneas de `territorios[0].serie`):
```json
{"anio": 2018, "pob_total": 131000, "pob_65_mas": 9100, "pob_menor_15": 29800, "indice": 30.5, "estado": "observado", "fuente": "EJEMPLO-ID"},
{"anio": 2019, "pob_total": 131500, "pob_65_mas": 9500, "pob_menor_15": 29400, "indice": 32.3, "estado": "interpolado", "fuente": "EJEMPLO-ID"},
{"anio": 2043, "pob_total": 128000, "pob_65_mas": 21000, "pob_menor_15": 21500, "indice": 97.7, "estado": "estimado", "fuente": "EJEMPLO-ID+OTRO-ID"}
```
*(Las cifras de los ejemplos son ilustrativas de formato, no son datos).*

---

## 2. `data/fichas.json`
Lo escribe `ingeniero-datos` y lo leen `frontend-mapa`, `disenador-personajes` y `/api/chat`.

```jsonc
{
  "version": 1,
  "territorios": {
    "<codigo>": {                           // 21 claves
      "nombre": "Popular",
      "personas_por_hogar":              Dato,   // unidad "personas"
      "estrato_predominante":            Dato,   // valor int 1–6, unidad "estrato"
      "imcv":                            Dato,   // 0–100, unidad "puntos"
      "pobreza_multidimensional":        Dato,   // 0–100, unidad "%"
      "equipamientos_salud":             Dato,   // int, unidad "equipamientos"
      "equipamientos_asistencia_social": Dato,   // int, unidad "equipamientos"
      "estaciones_metro":                Dato,   // int, unidad "estaciones" (incluye cable y tranvía si la fuente los trae)
      "pct_area_amenaza_alta":           Dato    // 0–100, unidad "%" — sirve de indicador de "ladera"
    }
  }
}
```
**Dato:** `{ "valor": number | null, "unidad": string, "fuente": string, "vigencia": string, "estado": string }`
- `vigencia` es el año o el periodo de la cifra (`"2023"`, `"2019–2021"`).
- Si no hay dato, va `valor: null` con `fuente: "SIN-DATO"`. La interfaz oculta ese campo. Nunca se rellena.

Ejemplo (3 líneas):
```json
"personas_por_hogar": {"valor": 3.1, "unidad": "personas", "fuente": "EJEMPLO-ID", "vigencia": "2023", "estado": "observado"},
"estrato_predominante": {"valor": 1, "unidad": "estrato", "fuente": "EJEMPLO-ID", "vigencia": "2023", "estado": "observado"},
"pct_area_amenaza_alta": {"valor": 12.4, "unidad": "%", "fuente": "EJEMPLO-ID", "vigencia": "2014", "estado": "observado"}
```

---

## 3. `data/comunas.geo.json`
Lo escribe `ingeniero-datos` y lo lee `frontend-mapa`.

- Es un `FeatureCollection` con **21 features** en WGS84 (lon, lat) y sin `crs`.
- `properties`: **solo** `{ "codigo": "01", "nombre": "Popular", "tipo": "comuna" }`.
- Debe pesar **menos de 150 KB**, con coordenadas de 5 decimales como máximo.
- Sentido de giro: los anillos exteriores van en el sentido que espera `d3-geo` (horario en coordenadas esféricas). Si se usa mapshaper, `-o geojson-type=FeatureCollection` y se verifica con `d3.geoArea < 2π`.

Ejemplo (3 líneas):
```json
{"type": "FeatureCollection", "features": [
  {"type": "Feature", "properties": {"codigo": "01", "nombre": "Popular", "tipo": "comuna"}, "geometry": {"type": "Polygon", "coordinates": [[[-75.548, 6.304], "..."]]}},
  {"type": "Feature", "properties": {"codigo": "60", "nombre": "San Cristóbal", "tipo": "corregimiento"}, "geometry": {"type": "MultiPolygon", "coordinates": ["..."]}}
```

---

## 4. `data/personajes.json`
Lo escribe `disenador-personajes` (generado con `scripts/generar_personajes.py`) y lo leen `frontend-mapa` y `/api/chat`.

```jsonc
{
  "version": 1,
  "modelo": "claude-fable-5-2",
  "generado": "2026-12-02",
  "decadas": [2000, 2010, 2020, 2030, 2040, 2050],
  "territorios": {
    "<codigo>": {                           // 21 claves
      "<decada>": Personaje                 // claves "2000" … "2050" (string)
    }
  }
}
```
**Personaje:**
`{ "nombre": str, "edad": int 65–92, "sexo": "mujer" | "hombre", "vive_con": str, "de_que_vive": str, "salud_cerca": str, "como_se_mueve": str, "un_dia": str (una frase), "frase": str (máx. 15 palabras), "datos_usados": [claves de fichas.json o de serie.json] }`

- **Década que se muestra** para un año `a`: `min(2050, round(a/10)*10)`, y los empates van hacia arriba (2005 → 2010).

Ejemplo (3 líneas):
```json
"01": {"2040": {"nombre": "Nombre Ficticio", "edad": 78, "sexo": "mujer", "vive_con": "con su nieta", "de_que_vive": "...", "salud_cerca": "...", "como_se_mueve": "...", "un_dia": "...", "frase": "...", "datos_usados": ["estrato_predominante", "personas_por_hogar"]}},
"14": {"2040": {"nombre": "Otro Nombre", "edad": 84, "sexo": "hombre", "...": "..."}},
"90": {"2040": {"nombre": "...", "edad": 71, "sexo": "mujer", "...": "..."}}
```

---

## 5. `/api/chat` (referencia para la interfaz)
- **Entrada** (POST JSON): `{ "codigo": "01", "decada": 2040, "mensajes": [{ "role": "user" | "assistant", "content": str }] }`.
- **Salida:** texto plano en streaming (`text/plain; charset=utf-8`). Si hay error: HTTP 4xx/5xx con `{ "error": "mensaje amable" }` y sin traza.
- El servidor lee `data/personajes.json`, `data/fichas.json` y `data/serie.json`, y la plantilla `prompts/chat-personaje.md`.

## 6. Datos de prueba (`data/mock/`)
- Tienen los mismos nombres de archivo y el mismo esquema que en `data/`. Todos los valores llevan `"fuente": "MOCK"` y `"estado": "estimado"`.
- Nunca salen de `data/mock/` ni se muestran en la demo.

---

## Changelog
<!-- Formato: - vX.Y · fecha · agente · cambio propuesto · motivo · [aceptado/pendiente] -->
- v1.1 · 2026-12-02 · ingeniero-datos · Se documenta el método usado en `serie.json` (`"metodo": "A"`). **Ciudad**: 2000–2004 `DANE-RETRO-1995-2004`, 2005–2017 `DANE-RETRO-2005-2017`, 2018–2042 `DANE-PPED-2018-2042` (todo `observado`; los quiebres de 2005 y 2018 NO se suavizan). 2043–2050 `estimado` (`DANE-PPED-2018-2042+DANE-PROY-DPTO-2050`): `pob_g(MED,t) = pob_g(ANT,t) × pob_g(MED,2042) / pob_g(ANT,2042)` para g ∈ {<15, 15–64, 65+}. **Territorios 2018–2030**: `DAP-PROY-COMUNA-QUINQ-2018-2030`, `observado`. **Territorios fuera de 2018–2030 (método B, `estimado`)**: `pob_g(c,t) = pob_g(MED,t) × pob_g(c,ancla) / Σ_c pob_g(c,ancla)`, con ancla 2018 si t<2018 y 2030 si t>2030 (redondeo por mayor resto, así Σ territorios = ciudad); fuente `DAP-PROY-COMUNA-QUINQ-2018-2030+<fuente de la ciudad ese año>`. Consecuencia: en los años estimados cada comuna conserva su participación del ancla, por lo que su índice se mueve con la ciudad pero con la estructura de edades de 2018 o 2030. Conciliación 2018–2030: Σ 21 territorios = DANE PPED de la ciudad (diferencia 0,00 %). `fichas.json`: `personas_por_hogar` (población DAP ÷ hogares DAP, 2026) y `estrato_predominante` (estrato con más manzanas) son cálculos propios y van como `estimado`; `estaciones_metro` cuenta Metro, cable y tranvía (sin Metroplús); equipamientos y estaciones se asignan por punto-en-polígono y 8 estaciones caen fuera de los 21 territorios (otros municipios). · documentación del método · [aceptado por orquestador]
- v1.1 · 2026-12-02 · frontend-mapa · §6: que los mocks puedan mezclar `estado` (`observado`/`interpolado`/`estimado`) e incluir algún `valor: null` con `SIN-DATO`, en vez de "todos `estimado`". `fuente` sigue siendo `MOCK` · sin esa mezcla no se pueden probar la trama de estimado, el rótulo ni el ocultamiento de campos (lo pide la tarea de fase 1); así quedó `scripts/mock.mjs` · [aceptado por orquestador]
- v1.1 · 2026-12-02 · frontend-mapa · §5: `/api/chat` responde además con la cabecera `X-Turnos-Restantes` (entero) y con HTTP 429 + `{ "error" }` pasado el turno 12; el conteo por personaje va en una cookie de sesión `m2040_turnos`. La entrada no cambia · la interfaz necesita saber cuándo se despide el personaje · [aceptado por orquestador]
