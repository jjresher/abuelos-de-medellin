# Demo — Medellín 2040 (2 minutos)

Cifras tomadas de `data/serie.json`, `data/fichas.json` y `data/personajes.json`. Si se regeneran los datos, hay que revisar este guion.

## Antes de empezar
- `npm run dev` corriendo, el navegador en pantalla completa a 1440×900, en la vista **Todo Medellín**, con el slider en **2000** y ningún panel abierto.
- Borra la cookie `m2040_turnos` (o usa una ventana privada) para tener los 12 turnos disponibles.
- Haz una prueba del chat 5 minutos antes. Así la caché del prompt queda caliente y la primera respuesta sale rápido.

## Guion

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0:00–0:15 | Pantalla en 2000. | "Esto es Medellín en el año 2000. El color es el índice de envejecimiento: cuántas personas de 65 años o más hay por cada 100 menores de 15. La ciudad entera estaba en **22**: casi cinco niños por cada persona mayor." |
| 0:15–0:40 | Dale **play**. Deja correr el slider. | "Miren cómo se oscurece primero el centro: Laureles, La América y El Poblado cruzan 100 antes de 2020. Las laderas del nororiente tardan mucho más." |
| 0:40–0:50 | Aparece el aviso del cruce (**2031**, índice **105,0**). Pausa. | "En **2031**, según la proyección oficial del DANE, Medellín tiene por primera vez más personas mayores que niños. Faltan cinco años." |
| 0:50–1:00 | Lleva el slider a **2040** (índice de la ciudad: **156,4**). Señala la trama. | "La trama marca los valores estimados: por comuna, la fuente solo publica de 2018 a 2030. Lo que se estima se ve como estimado." |
| 1:00–1:25 | Haz clic en **Popular (01)**. Muestra la ficha y luego el personaje. | "Popular, en 2040: índice **83,5**. Todavía no cruza; lo hará en 2045. Es estrato 1, con el 22,6 % del área en amenaza alta. Aquí vive **Edgar de Jesús Mosquera**, de 69 años, que manejó bus." Pregunta: **"¿Cómo hace para subir hasta su casa?"** |
| 1:25–1:50 | Haz clic en **El Poblado (14)**. | "El mismo año, al otro lado del río: índice **338,3**. Más de tres mayores por cada niño. Cruzó en 2016." Aquí vive **Catalina Zuluaga**, de 66 años: "Antes atendía muchos niños; ahora casi todos mis pacientes tienen mi edad." Pregunta: **"¿Quién la acompaña a usted cuando necesita ayuda?"** |
| 1:50–2:00 | Cierra el panel con la ciudad en 2040. | "Es la misma ciudad y la misma década, pero dos vejeces distintas. Cada cifra lleva su fuente y cada personaje dice qué datos usó." |

**Si el chat tarda o falla:** sigue con la ficha. El personaje y su frase ya cuentan la historia sin la respuesta en vivo.

## Preguntas probables del jurado

**1. ¿Por qué 2031 y 2040 aparecen como "observado", si son proyecciones?**
"Observado" quiere decir que la cifra se tomó tal cual la publica la fuente oficial, sin modelar nada nuestro. Para la ciudad, de 2018 a 2042, es la proyección del DANE (`DANE-PPED-2018-2042`). Lo que calculamos nosotros (las comunas fuera de 2018–2030 y la ciudad de 2043 a 2050) se marca como `estimado` y lleva trama en el mapa. El método está en `docs/contrato-datos.md`: se reparte el total de la ciudad según el peso de cada comuna en el año ancla, 2018 o 2030.

**2. ¿Los personajes son personas reales? ¿Cómo evitan que el modelo invente cifras o estereotipos?**
Son ficticios, uno por comuna y por década (126 en total). Se generaron a partir de la ficha de su comuna, y cada uno lleva `datos_usados`, los campos de la ficha en los que se basa. Hay reglas explícitas: por ejemplo, no puede hablar de lomas o escaleras si su comuna tiene menos del 10 % del área en amenaza alta. En el chat no da cifras que no estén en su ficha ni consejos médicos, y responde en menos de 110 palabras. Un verificador automático revisó los 126 sin encontrar fallas.

**3. ¿Para qué sirve esto más allá de la demo?**
Para ver *dónde* envejece la ciudad y no solo *cuánto*. La diferencia entre Popular y El Poblado en 2040 es de cuatro veces. Esa diferencia importa para decidir dónde poner centros día, rutas de salud o transporte accesible. El mapa vuelve el dato concreto y el personaje le pone cara. Todo se puede reconstruir desde las fuentes con `scripts/construir_datos.py`.
