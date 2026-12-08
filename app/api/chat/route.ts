// /api/chat · conversación con el personaje de una comuna y una década.
// Contrato (docs/contrato-datos.md §5 y changelog v1.1): entra { codigo, decada, mensajes } y sale
// text/plain en streaming, con la cabecera X-Turnos-Restantes. Los errores salen como { error } amable.
import { readFile } from "node:fs/promises";
import path from "node:path";

import Anthropic from "@anthropic-ai/sdk";
import { cookies } from "next/headers";

import { CABECERA_RESTANTES, ERROR_GENERICO, MAX_CARACTERES, MAX_MENSAJES, MAX_TURNOS } from "@/lib/chat";
import { cargarDatos } from "@/lib/datos";
import type { Dato, Mensaje } from "@/lib/tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MODELO_POR_DEFECTO = "claude-sonnet-5-5";
const MAX_TOKENS = 350;
const COOKIE_TURNOS = "m2040_turnos";
const RUTA_PLANTILLA = path.join(process.cwd(), "prompts", "chat-personaje.md");

const NO_ENTENDI = "No entendí el mensaje. Intenta escribirlo de nuevo.";
const NO_DISPONIBLE = "El chat no está disponible en este momento. Intenta más tarde.";
const MUY_OCUPADO = "Hay mucha gente conversando ahora. Intenta de nuevo en un momento.";
// Segundo bloque de system, sin caché: solo va en el último turno y no rompe el prefijo cacheado.
const DESPEDIDA =
  "Este es el último mensaje de esta conversación. Responde lo que te preguntan en dos o tres frases y despídete en una sola frase corta y cálida, como quien ya tiene que irse, sin mencionar límites ni turnos. En total, menos de 90 palabras.";

// El personaje no necesita razonamiento extendido, y los tokens de pensamiento cuentan dentro de max_tokens
// (con 350 dejaban la respuesta cortada a media frase). En claude-sonnet-5-5 el pensamiento se apaga con
// `thinking: { type: "between_tools" }` a secas ("disabled" devuelve 400) y solo se acepta con effort
// `high` o menor: aquí va siempre `effort: "low"`. Si CHAT_MODEL es otro modelo y rechaza `thinking`
// con un 400, se recuerda y se sigue sin ese campo, pero con el mismo effort.
let admiteThinking = true;

// Reintento del lado del servidor cuando el modelo declina por política (stop_reason "refusal").
const BETA_FALLBACK = "server-side-fallback-2026-07-01";
const PREFIERE_NO_HABLAR = "De eso prefiero no hablar, con su perdón. Pregúnteme más bien por mi vida o por cómo es vivir aquí.";

type ParamsChat = Pick<Anthropic.Beta.MessageCreateParamsStreaming, "model" | "max_tokens" | "system" | "messages">;
type Flujo = AsyncIterable<Anthropic.Beta.BetaRawMessageStreamEvent>;

async function abrirFlujo(cliente: Anthropic, base: ParamsChat, signal: AbortSignal): Promise<Flujo> {
  const comun = {
    ...base,
    stream: true as const,
    betas: [BETA_FALLBACK],
    fallbacks: "default" as const,
    output_config: { effort: "low" as const },
  };
  if (admiteThinking) {
    try {
      return await cliente.beta.messages.create({ ...comun, thinking: { type: "between_tools" } }, { signal });
    } catch (e) {
      if (!(e instanceof Anthropic.APIError && e.status === 400 && /thinking/i.test(e.message))) throw e;
      admiteThinking = false;
      console.warn("[api/chat] el modelo rechazó `thinking: between_tools`; se sigue sin ese campo (effort low)");
    }
  }
  return cliente.beta.messages.create(comun, { signal });
}

const TERMINA_BIEN = /[.!?…»”")\]]\s*$/;

const errorAmable = (error: string, status: number) =>
  Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

function leerTurnos(crudo: string | undefined): Record<string, number> {
  if (!crudo) return {};
  try {
    const obj: unknown = JSON.parse(crudo);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const limpio: Record<string, number> = {};
    for (const [clave, n] of Object.entries(obj)) {
      if (/^\d{2}-\d{4}$/.test(clave) && Number.isInteger(n) && (n as number) > 0) limpio[clave] = n as number;
    }
    return limpio;
  } catch {
    return {};
  }
}

function normalizar(entrada: unknown): Mensaje[] | null {
  if (!Array.isArray(entrada) || entrada.length === 0) return null;
  const mensajes: Mensaje[] = [];
  // Solo se envían al modelo los últimos 6 mensajes.
  for (const m of entrada.slice(-MAX_MENSAJES)) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const texto = content.trim().slice(0, MAX_CARACTERES);
    if (!texto) return null;
    // La API exige alternancia: dos mensajes seguidos del mismo rol se funden en uno.
    const previo = mensajes[mensajes.length - 1];
    if (previo && previo.role === role) previo.content += `\n${texto}`;
    else mensajes.push({ role, content: texto });
  }
  // La conversación que se manda al modelo empieza y termina con el usuario.
  while (mensajes.length && mensajes[0].role === "assistant") mensajes.shift();
  if (!mensajes.length || mensajes[mensajes.length - 1].role !== "user") return null;
  return mensajes;
}

let plantillaEnMemoria: string | null = null;
async function leerPlantilla(): Promise<string> {
  if (plantillaEnMemoria && process.env.NODE_ENV === "production") return plantillaEnMemoria;
  const cruda = await readFile(RUTA_PLANTILLA, "utf8");
  // El comentario HTML del inicio son instrucciones para quien integra: no se envía al modelo.
  plantillaEnMemoria = cruda.replace(/<!--[\s\S]*?-->/g, "").trim();
  return plantillaEnMemoria;
}

/** System prompt de un personaje. Es determinista para (codigo, decada), así se puede cachear. */
async function construirSystem(codigo: string, decada: number): Promise<string | null> {
  const { personajes, fichas, serie } = cargarDatos();
  const territorio = serie.territorios.find((t) => t.codigo === codigo);
  const personaje =
    Object.hasOwn(personajes.territorios, codigo) && Object.hasOwn(personajes.territorios[codigo], String(decada))
      ? personajes.territorios[codigo][String(decada)]
      : undefined;
  if (!territorio || !personaje) return null;

  const { nombre, ...campos } = fichas.territorios[codigo] ?? { nombre: territorio.nombre };
  const ficha: Record<string, unknown> = { nombre };
  for (const [clave, dato] of Object.entries(campos) as [string, Dato][]) {
    // Los campos sin dato (valor null, fuente "SIN-DATO") no se le cuentan al modelo.
    if (dato && typeof dato.valor === "number") {
      ficha[clave] = { valor: dato.valor, unidad: dato.unidad, vigencia: dato.vigencia, estado: dato.estado };
    }
  }
  const valores: Record<string, string> = {
    personaje: JSON.stringify(personaje, null, 2),
    ficha: JSON.stringify(
      { ficha, poblacion: territorio.serie.find((p) => p.anio === decada) ?? null, anio_cruce: territorio.anio_cruce },
      null,
      2,
    ),
    comuna: `${territorio.nombre} (${territorio.tipo})`,
    anio: String(decada),
    // El modelo calculaba mal su propio año de nacimiento ("en 1980 no había nacido" con 69 años en 2040).
    anio_nacimiento: typeof personaje.edad === "number" ? String(decada - personaje.edad) : "",
  };
  const plantilla = await leerPlantilla();
  const texto = plantilla.replace(/\{\{(\w+)\}\}/g, (marcador, clave: string) => valores[clave] ?? marcador);
  if (/\{\{\w+\}\}/.test(texto)) console.warn("[api/chat] quedaron marcadores sin rellenar en la plantilla");
  return texto;
}

function comoErrorAmable(e: unknown): Response {
  if (e instanceof Anthropic.APIError) {
    // Al servidor: solo estado y tipo. Nunca la llave ni el cuerpo de la petición.
    console.error("[api/chat] API", e.status ?? "sin-estado", e.name);
    if (e.status === 429 || e.status === 529) return errorAmable(MUY_OCUPADO, 503);
    if (e.status === 401 || e.status === 403 || e.status === 404) return errorAmable(NO_DISPONIBLE, 503);
    return errorAmable(ERROR_GENERICO, 502);
  }
  console.error("[api/chat]", e instanceof Error ? `${e.name}: ${e.message}` : "error desconocido");
  return errorAmable(ERROR_GENERICO, 500);
}

export async function POST(peticion: Request) {
  try {
    let cuerpo: unknown;
    try {
      cuerpo = await peticion.json();
    } catch {
      return errorAmable(NO_ENTENDI, 400);
    }
    const { codigo, decada, mensajes: crudos } = (cuerpo ?? {}) as Record<string, unknown>;
    if (typeof codigo !== "string" || typeof decada !== "number") {
      return errorAmable("No encontré a esa persona. Elige otra comuna en el mapa.", 400);
    }
    const system = await construirSystem(codigo, decada);
    if (!system) return errorAmable("No encontré a esa persona. Elige otra comuna en el mapa.", 400);
    const mensajes = normalizar(crudos);
    if (!mensajes) return errorAmable(NO_ENTENDI, 400);

    // Límite de turnos por personaje y sesión: cookie de sesión, sin estado en el servidor.
    const almacen = await cookies();
    const turnos = leerTurnos(almacen.get(COOKIE_TURNOS)?.value);
    const clave = `${codigo}-${decada}`;
    const usados = turnos[clave] ?? 0;
    if (usados >= MAX_TURNOS) {
      const nombre = cargarDatos().personajes.territorios[codigo][String(decada)].nombre;
      return errorAmable(`${nombre} ya se despidió. Mueve el año o elige otra comuna para conocer a otra persona.`, 429);
    }
    const turno = usados + 1;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error("[api/chat] falta ANTHROPIC_API_KEY en el entorno");
      return errorAmable(NO_DISPONIBLE, 503);
    }
    const cliente = new Anthropic({ apiKey, maxRetries: 1, timeout: 25_000 });
    const corte = new AbortController();
    peticion.signal.addEventListener("abort", () => corte.abort(), { once: true });

    // Si la API falla antes de empezar (llave, cuota, saturación), todavía se puede responder con un error amable.
    const flujo = await abrirFlujo(
      cliente,
      {
        model: process.env.CHAT_MODEL || MODELO_POR_DEFECTO,
        max_tokens: MAX_TOKENS,
        system: [
          { type: "text", text: system, cache_control: { type: "ephemeral" } },
          ...(turno === MAX_TURNOS ? [{ type: "text" as const, text: DESPEDIDA }] : []),
        ],
        messages: mensajes,
      },
      corte.signal,
    );

    // El turno solo se cuenta cuando la respuesta ya arrancó.
    turnos[clave] = turno;
    almacen.set(COOKIE_TURNOS, JSON.stringify(turnos), { httpOnly: true, sameSite: "lax", path: "/api/chat" });

    const codificador = new TextEncoder();
    const cuerpoStream = new ReadableStream<Uint8Array>({
      async start(controlador) {
        let cola = ""; // final de lo ya enviado, para saber si quedó a media frase
        let motivo: string | null = null;
        let salida = 0;
        try {
          for await (const evento of flujo) {
            if (evento.type === "content_block_delta" && evento.delta.type === "text_delta") {
              controlador.enqueue(codificador.encode(evento.delta.text));
              cola = (cola + evento.delta.text).slice(-12);
            } else if (evento.type === "message_start") {
              const u = evento.message.usage;
              console.info(`[api/chat] ${clave} turno ${turno}: entrada ${u.input_tokens}, caché escrita ${u.cache_creation_input_tokens ?? 0}, caché leída ${u.cache_read_input_tokens ?? 0}`);
            } else if (evento.type === "message_delta") {
              motivo = evento.delta.stop_reason;
              salida = evento.usage.output_tokens;
            }
          }
          console.info(`[api/chat] ${clave} turno ${turno}: fin ${motivo ?? "sin motivo"}, salida ${salida} tokens`);
          // El SDK termina en silencio si se aborta: eso no es una respuesta completa.
          if (corte.signal.aborted) throw new Error("abortado");
          // El modelo (y su reemplazo) declinó: el personaje lo dice con amabilidad, nunca queda un texto vacío.
          if (motivo === "refusal") {
            const puente = !cola.trim() ? "" : TERMINA_BIEN.test(cola) ? " " : "… ";
            controlador.enqueue(codificador.encode(puente + PREFIERE_NO_HABLAR));
            controlador.close();
            return;
          }
          // Sin una sola palabra (p. ej. todo el presupuesto se fue antes del texto) no hay respuesta que mostrar.
          if (!cola.trim()) throw new Error("respuesta vacía");
          // Si se acabaron los tokens o el flujo se cortó a media frase, se cierra con puntos suspensivos.
          const completa = motivo === "end_turn" || motivo === "stop_sequence";
          if (!completa && !TERMINA_BIEN.test(cola)) controlador.enqueue(codificador.encode("…"));
          controlador.close();
        } catch (e) {
          // Corte a mitad de respuesta: se cierra con error y la interfaz muestra su mensaje amable.
          if (!corte.signal.aborted) console.error("[api/chat] corte en el streaming:", e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 120) : "desconocido");
          controlador.error(new Error("streaming interrumpido"));
        }
      },
      cancel() {
        corte.abort();
      },
    });

    return new Response(cuerpoStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
        [CABECERA_RESTANTES]: String(MAX_TURNOS - turno),
      },
    });
  } catch (e) {
    return comoErrorAmable(e);
  }
}
