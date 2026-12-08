# Kit Medellín 2040: cómo arrancar

## 1. Preparar la carpeta
```bash
mkdir medellin-2040 && cd medellin-2040
# copia aquí el contenido del kit (CLAUDE.md, PROMPT_INICIAL.md, .claude/, .gitignore)
git init
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env.local   # tu llave de la Console
echo "CHAT_MODEL=claude-sonnet-5-5" >> .env.local
```

## 2. Abrir Claude Code con el orquestador
```bash
claude --model opus
```
Pulsa `Shift+Tab` hasta quedar en modo plan y pega el contenido de `PROMPT_INICIAL.md`. Revisa el plan, apruébalo y deja que arranque.

## 3. Quién hace qué

| Rol | Modelo | Esfuerzo | Cuándo entra | Corre en | Se comunica con |
|---|---|---|---|---|---|
| Orquestador (sesión principal) | Opus 5.5 | Alto | Siempre | Primer plano | Con todos, por delegación y por archivos |
| investigador-datos (×3) | Sonnet 5.5 | Medio | Fase 1 | Segundo plano, en paralelo | Escribe en `docs/fuentes.md` |
| frontend-mapa | **Fable 5.2** | Alto | Fase 1 (con datos de prueba) y fase 4 | Primer plano | Lee el contrato y los JSON |
| ingeniero-datos | Sonnet 5.5 | Medio | Fase 2 | Primer plano | Lee las fuentes y escribe los JSON |
| disenador-personajes | Opus 5.5, y su script llama a **Fable 5.2** por la API | Alto | Fase 3 | Primer plano | Lee los JSON y escribe `personajes.json` |
| verificador | Haiku 5.5 | Bajo | Al cierre de las fases 2, 3 y 4 | Primer plano | Escribe en `docs/verificacion.md` |
| Chat de la app (no es agente) | Sonnet 5.5 (cambiable a Haiku 5.5) | — | En la demo | — | — |

**Por qué no se hablan directamente:** cada mensaje entre agentes llena el contexto de ambos y se paga dos veces. Se comunican por archivos (`docs/contrato-datos.md` es el contrato) y el orquestador decide. Cuando un agente debe corregir algo, se reanuda el mismo, que ya tiene su historial.

## 4. Precios (API, USD por millón de tokens)
| Modelo | Entrada | Salida | Lectura de caché |
|---|---|---|---|
| Fable 5.2 | $8 | $40 | $0,20 |
| Opus 5.5 | $4 | $20 | $0,20 |
| Sonnet 5.5 | $2 | $10 | $0,10 |
| Haiku 5.5 (≤100K) | $0,10 | $0,50 | $0,01 |

Estimado grueso para todo el build: **entre 15 y 35 USD**. Lo que más pesa es la salida de Fable en el frontend. Vigílalo con `/cost`.

## 5. Si se te acaba el tiempo
Recorta en este orden: los equipamientos de la ficha, los años intermedios del slider (dejas solo las décadas) y el cambio de personaje por década (dejas solo el de 2040).
