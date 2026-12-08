// Servidor falso de la API de Messages (solo streaming) para probar /api/chat SIN gastar créditos.
// Uso:
//   node scripts/mock-anthropic.mjs            # escucha en http://127.0.0.1:3999
//   ANTHROPIC_BASE_URL=http://127.0.0.1:3999 ANTHROPIC_API_KEY=clave-de-prueba npx next dev -p 3211
// (las variables del proceso mandan sobre .env.local, así la llave real no sale de la máquina).
// El último mensaje del usuario elige el caso: "modo:largo", "modo:max_tokens", "modo:corte",
// "modo:vacio", "modo:rechazo", "modo:rechazo_parcial", "modo:401", "modo:529". Sin modo, responde un texto corto.
// Como claude-sonnet-5-5, devuelve 400 a `thinking: { type: "disabled" }` y a `between_tools` con más campos.
// Con MOCK_RECHAZA_THINKING=1 devuelve 400 a cualquier `thinking` (otro modelo que no lo admite).
import { createServer } from "node:http";

const PUERTO = Number(process.env.PUERTO_MOCK ?? 3999);
const CORTO = "Respuesta simulada del servidor de prueba. Aquí no hay modelo, solo un texto fijo para revisar el streaming. ¿Y usted cómo está?";
const LARGO = Array.from({ length: 14 }, (_, i) => `Esta es la frase número ${i + 1} de una respuesta larga y simulada, para ver cómo se comporta el chat.`).join(" ");

createServer(async (req, res) => {
  let crudo = "";
  for await (const trozo of req) crudo += trozo;
  let cuerpo = {};
  try {
    cuerpo = JSON.parse(crudo);
  } catch {}
  const ultimo = cuerpo.messages?.at(-1)?.content ?? "";
  const modo = /modo:(\w+)/.exec(typeof ultimo === "string" ? ultimo : JSON.stringify(ultimo))?.[1] ?? "corto";
  const system = Array.isArray(cuerpo.system) ? cuerpo.system : [];
  console.log(
    `[mock] ${req.method} ${req.url} modo=${modo} model=${cuerpo.model} max_tokens=${cuerpo.max_tokens} stream=${cuerpo.stream} ` +
      `system=${system.length} bloques (cache_control en el 1.º: ${Boolean(system[0]?.cache_control)}; chars: ${system.map((b) => b.text?.length).join("+")}) ` +
      `mensajes=${cuerpo.messages?.map((m) => m.role[0]).join("")} thinking=${cuerpo.thinking ? JSON.stringify(cuerpo.thinking) : "omitido"} effort=${cuerpo.output_config?.effort ?? "omitido"} fallbacks=${JSON.stringify(cuerpo.fallbacks ?? null)} beta=${req.headers["anthropic-beta"] ?? "ninguna"} llave=${[req.headers["x-api-key"], req.headers.authorization].some((v) => v === "clave-de-prueba" || v === "Bearer clave-de-prueba") ? "de-prueba" : "OTRA"}`,
  );
  if (process.env.VOLCAR_SYSTEM) console.log(system.map((b) => b.text).join("\n=====\n"));

  const thinkingInvalido = cuerpo.thinking && (cuerpo.thinking.type === "disabled" || (cuerpo.thinking.type === "between_tools" && Object.keys(cuerpo.thinking).length > 1));
  if (cuerpo.thinking && (process.env.MOCK_RECHAZA_THINKING || thinkingInvalido)) {
    res.writeHead(400, { "content-type": "application/json" });
    return res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "thinking.type: 'disabled' is not supported for this model (simulado)" } }));
  }
  if (modo === "401" || modo === "529") {
    res.writeHead(Number(modo), { "content-type": "application/json" });
    return res.end(JSON.stringify({ type: "error", error: { type: modo === "401" ? "authentication_error" : "overloaded_error", message: "simulado" } }));
  }
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  const enviar = (evento, datos) => res.write(`event: ${evento}\ndata: ${JSON.stringify({ type: evento, ...datos })}\n\n`);
  const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const texto = modo === "corto" ? CORTO : LARGO;
  const trozos = texto.match(/\S+\s*/g);
  enviar("message_start", { message: { id: "msg_mock", type: "message", role: "assistant", model: cuerpo.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 20, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 2500 } } });
  enviar("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  const hasta = modo === "vacio" || modo === "rechazo" ? 0 : modo === "rechazo_parcial" ? 9 : trozos.length;
  for (let i = 0; i < hasta; i++) {
    if (res.destroyed) return console.log("[mock] el cliente cortó la conexión");
    await pausa(modo === "corto" ? 25 : 45);
    if (modo === "corte" && i === 40) return res.destroy();
    // max_tokens: se detiene a mitad de la frase 11.
    if (modo === "max_tokens" && i === 185) break;
    enviar("content_block_delta", { index: 0, delta: { type: "text_delta", text: trozos[i] } });
  }
  enviar("content_block_stop", { index: 0 });
  enviar("message_delta", { delta: { stop_reason: modo.startsWith("rechazo") ? "refusal" : modo === "max_tokens" || modo === "vacio" ? "max_tokens" : "end_turn", stop_sequence: null }, usage: { output_tokens: 123 } });
  enviar("message_stop", {});
  res.end();
}).listen(PUERTO, "127.0.0.1", () => console.log(`[mock] API falsa en http://127.0.0.1:${PUERTO}`));
