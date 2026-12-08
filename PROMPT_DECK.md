# Prompt: deck del proyecto (para Claude Code con Fable 5.2)

## Datos que completa Talis antes de pasarlo
- NOMBRE DEL PROYECTO: Canas   (cámbialo si elegiste otro)
- FORMATO QUE PIDE EL EVENTO: .pptx   (o PDF)
- FECHA LÍMITE: ________
- COSTO TOTAL DEL BUILD (de /cost): ________   (si no lo tienes, borra esta línea y la mención en la diapositiva 5)

---

Eres el diseñador del deck de **NOMBRE DEL PROYECTO**, un proyecto del Build Day de Claude (track Delight). Trabajas con Fable 5.2 y esta es tu única tarea: construir una presentación corta, hermosa y verificable a partir de lo que ya está construido en esta carpeta. No modificas la app ni los datos.

## Qué es el proyecto
Un mapa de las 21 comunas y corregimientos de Medellín con un slider de 2000 a 2050 que colorea cada territorio según cuántas personas de 65 años o más hay por cada 100 menores de 15. Cuando la ciudad cruza 100 aparece un aviso. Al hacer clic en una comuna se abre una ficha con datos y un personaje ficticio de esa comuna y esa década, con el que se chatea por texto. Se construyó con un equipo de agentes de Claude Code.

## Qué lees (en este orden, solo rutas necesarias)
1. `CLAUDE.md` y `docs/demo.md`: el contexto y el guion de la demo.
2. `docs/fuentes.md` y `docs/verificacion.md`: de dónde sale cada dato y qué se verificó.
3. `capturas/`: las capturas de la app. Mira las imágenes para elegir las mejores.
4. `data/serie.json`: no lo abras entero. Con un script corto saca solo el año de cruce de la ciudad, el índice de 2000, 2026 y 2050, y los años de cruce de las 3 comunas que primero y las 3 que último cruzan.
5. `data/personajes.json`: lee 2 o 3 personajes para citar una frase.
6. `src/app/globals.css` o el CSS principal: para tomar los colores y la tipografía de la app y que el deck se vea de la misma familia.

No leas `.env.local`, `vendor-ref/` ni archivos grandes.

## Estructura (7 diapositivas, 16:9)
1. **Portada:** el nombre, una frase corta y una captura del mapa ya "canoso" (por ejemplo 2050).
2. **El problema:** Medellín cruza el punto de "más personas mayores que niños" en el año que diga `serie.json`. Un dato central grande y una línea de contexto.
3. **Qué construimos:** mapa de 21 territorios, slider 2000–2050, ficha con datos y personaje con chat. Una captura grande.
4. **La demo:** 3 capturas en secuencia (2000, el año del cruce, una comuna con su personaje y una pregunta del chat).
5. **Cómo se hizo:** el equipo de agentes con su rol y su modelo (orquestador Opus 5.5; investigadores y datos con Sonnet 5.5; frontend con Fable 5.2; personajes con Opus 5.5 y generación con Fable 5.2; verificador con Haiku 5.5), cómo se comunicaron (por archivos y un contrato de datos) y el costo total si lo tienes.
6. **Honestidad con los datos:** qué es observado, interpolado y estimado, y la regla de no inventar cifras. Un ejemplo real tomado de `fuentes.md`.
7. **Qué sigue:** 2 o 3 líneas sobre hacia dónde puede crecer. Sin hablar de negocios.

## Reglas de contenido
- Cada cifra sale de `data/` mediante un script. No escribas ningún número de memoria. Lo estimado se marca como estimado.
- Los personajes son ficticios y se rotulan así.
- Español natural. Máximo unas 25 palabras de cuerpo por diapositiva: una idea por diapositiva.
- En las notas del orador de cada diapositiva, un guion de 20 a 30 segundos.
- Si una captura que necesitas no existe, no la inventes: dímelo y la tomo yo.

## Diseño
- Una sola identidad visual, tomada de la app: mismos colores y misma familia tipográfica. Capturas grandes, casi a sangre, con esquinas coherentes. Mucho aire.
- Nada de plantillas genéricas, degradados de relleno ni viñetas de cuatro niveles. Si hay una skill de diseño disponible (por ejemplo `design-taste-frontend` o `frontend-design`), cárgala antes de diseñar.
- Contraste alto y texto legible desde el fondo de una sala.

## Cómo lo construyes
- Crea `scripts/construir_deck.py` que se pueda volver a correr con un solo comando. Usa `python-pptx` dentro de un entorno virtual `.venv` (no con sudo ni `--break-system-packages`).
- Salida: `docs/deck/NOMBRE.pptx` y su versión en PDF.
- **Verifica mirando:** convierte a PDF con LibreOffice (`soffice --headless --convert-to pdf`) y a imágenes con `pdftoppm`, y mira cada diapositiva. Busca texto cortado, contraste bajo, imágenes estiradas y márgenes desiguales. Máximo 2 rondas de corrección. Si LibreOffice no está instalado, dímelo y no lo instales con sudo.
- Verifica también que cada cifra del deck coincide con la salida de tu script.

## Costos y límites
- No lances subagentes. Esta tarea la haces tú solo.
- No hagas commit ni push. No toques la app, los datos ni Medellín Modelo Digital.
- Si algo falla más de 2 veces, para y pregúntame.

## Tu respuesta final
5 líneas máximo: la ruta de los archivos, qué cifras usaste y de dónde salen, y lo que me toca revisar a mí.
