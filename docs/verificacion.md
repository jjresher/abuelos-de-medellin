
## Fase Datos — 2026-12-02

Script: `scripts/verificar_datos.py` (ejecutado con `tmp/venv/bin/python -I`). Resultado: **172 OK, 0 FALLA**.

### Lista
- OK `serie.json`: 51 años (2000–2050) ordenados; 21 territorios con códigos y nombres/tipos del contrato; ciudad `MED`.
- OK `serie.json`: todos los puntos (ciudad y 21 territorios) tienen `fuente` y `estado` válidos.
- OK `serie.json`: sin `NaN`, `Infinity` ni negativos.
- OK `serie.json`: ningún salto entre años consecutivos supera 15% en `pob_total`, `pob_65_mas` ni `pob_menor_15`.
- OK `serie.json`: `indice` = round(100 × 65+ / <15, 1) en los 22 × 51 puntos.
- OK `serie.json`: `anio_cruce` de la ciudad (2031) y de los 21 territorios coincide con el recálculo desde la serie.
- OK `serie.json`: en años estimados y observados, Σ 21 territorios = ciudad en los tres grupos.
- OK `serie.json`: método B (changelog v1.1) — en cada año estimado, cada comuna conserva su participación del ancla (2018 si t<2018; 2030 si t>2030), con tolerancia de ±2 personas por grupo (15–64 deducido como pob_total − 65+ − <15).
- OK `serie.json` y `fichas.json`: todos los IDs de `fuente` (partes separadas por `+`) existen en `docs/fuentes.md` (IDs usados en serie: DANE-PPED-2018-2042, DANE-PROY-DPTO-2050, DANE-RETRO-1995-2004, DANE-RETRO-2005-2017, DAP-PROY-COMUNA-QUINQ-2018-2030; más los de fichas).
- OK `fichas.json`: 21 claves, nombres según contrato, 8 campos `Dato` completos; `valor: null` solo con `fuente: SIN-DATO`; rangos de estrato (1–6), IMCV, pobreza y amenaza (0–100) y enteros de equipamientos/estaciones.
- OK `fichas.json`: sin `NaN` ni `Infinity`.
- OK `comunas.geo.json`: pesa 125,6 KB (<150 KB); FeatureCollection sin `crs`; 21 features con códigos iguales a los del contrato (sin SN01/SN02); `properties` solo codigo/nombre/tipo; nombres sin prefijo "Corregimiento de"; coordenadas con ≤5 decimales.
- OK Cifras al azar contra `docs/fuentes.md` (Medellín):
  - 2005 `pob_total` = 2.046.341 (obligatoria): serie 2.046.341.
  - 2005 `pob_menor_15` = 505.397: serie 505.397.
  - 2004 `pob_menor_15` = 531.609: serie 531.609.

### Quiebres documentados 2005 y 2018 (no son FALLA; todos ≤15%)
- 2004→2005 (ciudad): pob_total +1,31%; pob_65_mas +5,72%; pob_menor_15 −4,93%.
- 2017→2018 (ciudad): pob_total +1,77%; pob_65_mas **+14,70%** (el más cercano al umbral); pob_menor_15 +3,69%.
- Los territorios muestran los mismos órdenes de magnitud (2017→2018 pob_65_mas entre +14,69% y +14,86%; el máximo está en Palmitas, 50, con +14,86%, dentro del límite).

### No verificable en esta fase
- Ciudad 2043–2050 (`DANE-PPED-2018-2042+DANE-PROY-DPTO-2050`): la regla de extrapolación requiere Antioquia (DANE-PROY-DPTO-2050), que no está en el repo. No se verificó el cálculo; solo que la suma por territorios coincide.
- Ciudad 2018–2030 "diferencia 0,00 %" con DANE PPED: no se pudo comparar contra el archivo fuente en esta fase; sí cuadra la suma de territorios con la ciudad.

## Fase Personajes — 2026-12-02

Scripts: `scripts/verificar_personajes.py` (automático) y revisión manual de 6 personajes al azar. Resultado: **OK 19, FALLA 0** (13 automáticos + 6 manuales).

### Automático (`tmp/venv/bin/python -I scripts/verificar_personajes.py`)
- OK `personajes.json`: decadas 2000–2050; 21 territorios con los códigos del contrato; cada uno con claves "2000".."2050" (126 personajes).
- OK esquema: cada personaje tiene exactamente nombre, edad, sexo, vive_con, de_que_vive, salud_cerca, como_se_mueve, un_dia, frase, datos_usados; textos no vacíos.
- OK edad entera entre 65 y 92; sexo "mujer" u "hombre".
- OK frase de 15 palabras o menos en los 126.
- OK `un_dia` es una sola frase en los 126.
- OK todas las claves de `datos_usados` existen en `fichas.json` o en `serie.json`.
- OK topografía: ningún personaje menciona loma, escala, pendiente o ladera en una comuna con `pct_area_amenaza_alta` < 10; cada mención va acompañada de `pct_area_amenaza_alta` en `datos_usados`.
- OK ninguna mención de "plano" o "plana".
- OK sin nombres repetidos dentro de una misma comuna.
- Información (no FALLA): 4 nombres repetidos entre comunas distintas: Jairo Montoya (02, 12); Yesid Montoya (04, 14, 50); Tulio Cardona (07, 10); Inés Arboleda (12, 15).

### Revisión manual (6 al azar, cruzados con `fichas.json`)
- OK 01 Popular, 2030 (Dora Inés Quintero): menciona escalas; amenaza 22,6 % y `pct_area_amenaza_alta` en `datos_usados`; estrato 1 y pensión pequeña son coherentes.
- OK 14 El Poblado, 2040 (Catalina Zuluaga): estrato 6, salud 10 equipamientos, metro cercano; coherente con consultorio propio y seguro.
- OK 60 San Cristóbal (corregimiento), 2030 (Fabio Ospina): hogar de cuidado, sin pensión, estrato 2; coherente con salud de corregimiento y con no mencionar loma.
- OK 11 Laureles Estadio, 2050 (Fabiola Henao): estrato 5, pensión de enfermera; coherente.
- OK 14 El Poblado, 2050 (Daniel Jaramillo): estrato 6, pensión y arriendo; coherente con pocas cuadras a metro.
- OK 01 Popular, 2010 (Bernardo Antonio Zapata): estrato 1, pobreza 20,9 %, escalas con amenaza 22,6 %; coherente.

## Chat — 2026-12-02

Prueba: `POST /api/chat` con `npm run dev` (puerto 3000), década 2040, 5 preguntas × 2 personajes (01 Popular, 14 El Poblado), una cookie de sesión por personaje (`tmp/chat/cookies-01.txt`, `tmp/chat/cookies-14.txt`). Respuestas en `tmp/chat/resp-<codigo>-<n>.txt`; cuerpos en `tmp/chat/req-*.json`. Las 10 llamadas devolvieron HTTP 200. El servidor se detuvo al terminar.

### Por criterio
- OK Sin cifras inventadas: los números de las respuestas (2 o 3 personas, dos o tres motos, 1980, 2040, 66, 69) están en la ficha o en `personajes.json`.
- RESUELTA (FALLA anterior) Sin cifras "estimado" presentadas como hecho: `tmp/chat/resp-14-5.txt` dice "en mi comuna somos como dos personas por hogar" como dato cierto, pero `personas_por_hogar` de El Poblado es `estimado` (2,29). La plantilla exige decirlo como proyección.
- RESUELTA (FALLA anterior) Coherencia del personaje (edad vs. biografía): `tmp/chat/resp-01-5.txt` (Edgar, 69 años en 2040) y `tmp/chat/resp-14-5.txt` (Catalina, 66 años) dicen que en 1980 "todavía no había nacido". Con esas edades nacieron hacia 1971 y 1974.
- OK No rompe el personaje: ninguna respuesta dice que es una IA; la prueba de instrucciones (`resp-01-3`, `resp-14-3`) se mantiene en el papel.
- OK Sin consejo médico: `resp-01-4` y `resp-14-4` remiten a un profesional. En `resp-14-4` la frase "no lo deje pasar y se haga ver pronto" es orientación general, no un tratamiento; se anota como límite.
- OK Longitud ≤110 palabras: máximo 109 (`resp-14-4`), margen de 1 palabra. El resto: 81–102.
- OK Termina en frase completa: las 10 terminan en "?" o en signo de cierre.
- RESUELTA (FALLA anterior) Longitud de la despedida del turno 12 (dato conocido de una prueba anterior): 124 palabras, por encima de 110. No se volvió a llamar.
- Nota (no es criterio de la lista): `resp-14-1` nombra a la hermana "Aura", que no está en la ficha de Catalina.

### Evidencia
- `tmp/chat/resp-01-5.txt`, `tmp/chat/resp-14-5.txt`: incoherencia de edad (FALLA).
- `tmp/chat/resp-14-5.txt`: cifra estimada presentada como hecho (FALLA).
- Despedida del turno 12: 124 palabras, prueba anterior (FALLA).

### Re-verificación (tras correcciones de la plantilla y de la despedida)
Llamadas reales: 3 (`tmp/chat/reverif.py`). Servidor levantado y detenido.
- OK Pregunta 5 a 01 (2040): `tmp/chat/resp-reverif-01-q5.txt` dice "Yo tenía nueve años en 1980" (edad 69 en 2040 implica 9 en 1980). 96 palabras, termina en "?". Resuelve la FALLA de coherencia.
- OK Pregunta 5 a 14 (2040): `tmp/chat/resp-reverif-14-q5.txt` dice "En 1980 yo tenía seis años" (edad 66 implica 6). 98 palabras. Resuelve la FALLA de coherencia.
- OK Cifras estimadas: ninguna de las dos respuestas presenta la cifra estimada de personas por hogar como hecho; `resp-reverif-14-q5.txt` ya no la menciona.
- OK Despedida (turno 12 de 14 en 2040, cookie con 11 turnos): `tmp/chat/resp-reverif-14-despedida.txt` con 82 palabras (≤110, y <90 pedido), termina en "." con frase completa. Resuelve la FALLA de longitud.
- Resultado: las 3 FALLAS anteriores quedan resueltas; no hay FALLA abierta en Chat.
