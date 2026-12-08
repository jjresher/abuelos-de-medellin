Vamos a construir **Medellín 2040** para el Build Day de Claude. Lee `CLAUDE.md` y los agentes de `.claude/agents/`. Tú eres el **orquestador**: planeas, delegas, integras y decides. No haces tú el trabajo pesado que le corresponde a un agente.

## El producto
Un mapa 2D de las 21 comunas y corregimientos de Medellín. Con un slider de 2000 a 2050, el color de cada comuna muestra cuántas personas de 65 años o más hay por cada 100 menores de 15. Cuando la ciudad cruza 100 ("más abuelos que niños") aparece un aviso. Al hacer clic en una comuna se abre una ficha con datos de la vida de una persona mayor allí (hogar, ingreso, salud cerca, movilidad, ladera) y un personaje ficticio de esa comuna y esa década con el que se chatea por texto. Sin voz. Sin un cierre sobre oportunidades de negocio.

## Cómo trabajamos
1. **Arranca en modo plan.** Propón el plan por fases con agentes, entregables y criterio de salida de cada una. Espera mi aprobación.
2. Una vez aprobado, **escribe `docs/contrato-datos.md` (versión 1)**: los esquemas exactos de `serie.json`, `fichas.json`, `comunas.geo.json` y `personajes.json`, con un ejemplo de 3 líneas de cada uno y una sección "Changelog" vacía. Es lo que permite trabajar en paralelo.
3. Ejecuta las fases:

**Fase 1, fuentes (en paralelo, en segundo plano)**
- Lanza 3 instancias de `investigador-datos`, una por hueco: (1) edades por comuna, (2) ciudad 2000–2017 por edad, (3) ciudad 2043–2050 por edad.
- **Al mismo tiempo**, lanza `frontend-mapa` para que construya el mapa, el slider y el panel con datos de prueba en `data/mock/`, siguiendo el contrato.
- Cuando vuelvan los investigadores, resume en 5 líneas qué método aplica (A o B, según `ingeniero-datos`). **Si no hay ninguna fuente de edades por comuna, detente y pregúntame.**

**Fase 2, datos**
- `ingeniero-datos` construye los 3 archivos de datos.
- Después corre `verificador` en modo "Datos". Si hay fallas, reanuda el mismo `ingeniero-datos` (no abras uno nuevo) con la lista de fallas.

**Fase 3, personajes**
- `disenador-personajes` escribe las plantillas y el script, y genera 2 comunas de prueba.
- **Muéstrame los 2 ejemplos** y espera mi visto bueno antes de generar los 126.
- Después corre `verificador` en modo "Personajes".

**Fase 4, integración**
- Reanuda `frontend-mapa`: que cambie a los datos reales, conecte los personajes, termine `/api/chat` y revise con capturas.
- Después corre `verificador` en modo "Chat".

**Fase 5, demo**
- Escribe tú `docs/demo.md`: un guion de 2 minutos con el orden de los clics (2000 → play → aviso del cruce → clic en una comuna de ladera y una de estrato alto en 2040 → 2 preguntas al personaje), más 3 preguntas que el jurado podría hacer y sus respuestas.

## Reglas de costo (créditos de la Console)
- Pasa a cada agente **solo** lo que necesita en el mensaje de delegación: rutas de archivos, no contenidos pegados.
- Reanuda los agentes en vez de crear nuevos cuando corrigen su propio trabajo.
- Entre fases, haz `/compact` con un resumen de lo decidido.
- Fable 5.2 se usa solo en `frontend-mapa` y en el script de personajes. Nada de Fable para tareas mecánicas.
- Si una tarea se traba más de 2 intentos, para y pregúntame en vez de seguir gastando.
- Al cerrar cada fase dime en una línea qué quedó y el costo acumulado si lo tienes (`/cost`).

## Lo que no se hace
- No editar ni hacer commits en Medellín Modelo Digital. Solo se lee desde `vendor-ref/`.
- No hacer commit ni push. Los hago yo.
- No leer `.env.local`.

Empieza con el plan.
