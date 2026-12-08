# Medellín 2040 — contexto del proyecto

Mapa 2D de las 21 comunas y corregimientos de Medellín con un slider de 2000 a 2050 que muestra cómo envejece la ciudad. Al hacer clic en una comuna se abre una ficha con datos y un personaje ficticio (una persona mayor de esa comuna en ese año) con el que se chatea por texto. Es para el Build Day de Claude (track Delight).

## Reglas que no se negocian
- **No tocar Medellín Modelo Digital.** Si hace falta algo de ese proyecto, se clona el repo público en `vendor-ref/` (está en `.gitignore`) y se copian archivos de ahí. Nunca se edita el original.
- **No inventar cifras.** Cada valor lleva `fuente` (ID) y `estado`: `observado`, `interpolado` o `estimado`. Lo estimado se ve rotulado en la interfaz.
- **Sin voz.** El chat es solo texto.
- **No hacer commits ni push.** Los hace Talis. Si llegara a pedir uno: autor `jjresher`, sin líneas `Co-Authored-By` ni enlaces de sesión.
- **La llave de API** va en `.env.local` y nunca se lee, imprime ni sube.

## Contratos (los agentes se comunican por estos archivos)
| Archivo | Lo escribe | Lo lee |
|---|---|---|
| `docs/fuentes.md` | investigador-datos | ingeniero-datos, orquestador |
| `docs/contrato-datos.md` | orquestador (versión 1); cambios en su changelog | todos |
| `data/serie.json` | ingeniero-datos | frontend-mapa, disenador-personajes |
| `data/fichas.json` | ingeniero-datos | frontend-mapa, disenador-personajes |
| `data/comunas.geo.json` | ingeniero-datos | frontend-mapa |
| `data/personajes.json` | disenador-personajes | frontend-mapa, `/api/chat` |
| `docs/verificacion.md` | verificador | orquestador |

## Ahorro de tokens
- Los agentes devuelven un resumen de 150 palabras como máximo; el detalle queda en archivos.
- Nunca se leen enteros los archivos grandes (xlsx del DANE, GeoJSON sin simplificar, `vendor-ref/public/data/edificios.pmtiles`). Se procesan con scripts que imprimen solo conteos o muestras.
- No se pega en el chat la salida completa de comandos: `head`, `tail` o `wc`.

## Stack
Next.js con App Router, un mapa SVG con `d3-geo` (21 polígonos, sin teselas ni 3D) y una ruta `/api/chat` que llama a la API de Claude. Se despliega en Vercel.
