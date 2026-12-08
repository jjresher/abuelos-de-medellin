// Capturas de verificación con Playwright. Requiere la app corriendo.
// Uso: node scripts/capturas.mjs [urlBase] [--chat-real]
//   Sin --chat-real NO se llama a /api/chat (no gasta créditos): mapa, panel, chips, personaje.
//   Con --chat-real se hacen EXACTAMENTE 3 llamadas reales al modelo:
//     1. escritorio, 2031, El Poblado: primera pregunta.
//     2. mismo hilo, con la cookie simulada en 11 turnos: segunda pregunta = turno 12 (despedida).
//     3. móvil, 2050, Laureles Estadio: primera pregunta.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const CHAT_REAL = args.includes("--chat-real");
const BASE = args.find((a) => a.startsWith("http")) ?? "http://localhost:3000";
// CAPTURAS_DIR permite ensayar contra scripts/mock-anthropic.mjs sin pisar las capturas reales.
const SALIDA = process.env.CAPTURAS_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "capturas");
mkdirSync(SALIDA, { recursive: true });

const TAMANOS = {
  escritorio: { width: 1440, height: 900 },
  movil: { width: 390, height: 844 },
};
const ANIOS = [2000, 2031, 2050];
const COMUNA_DE = { 2000: "01", 2031: "14", 2050: "11" };
const MAX_LLAMADAS = 3;
const problemas = [];
let llamadas = 0;

// Sin hinting: el Chromium headless de Linux descuadra el espaciado de las letras en las capturas.
const navegador = await chromium.launch({ args: ["--font-render-hinting=none"] });
for (const [nombre, viewport] of Object.entries(TAMANOS)) {
  const movil = nombre === "movil";
  const contexto = await navegador.newContext({ viewport, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil });
  const pagina = await contexto.newPage();
  pagina.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problemas.push(`[${nombre}] consola ${m.type()}: ${m.text().slice(0, 300)}`);
  });
  pagina.on("pageerror", (e) => problemas.push(`[${nombre}] excepción: ${e.message.slice(0, 300)}`));
  pagina.on("response", (r) => {
    if (r.status() >= 400) problemas.push(`[${nombre}] HTTP ${r.status()} ${r.url()}`);
  });
  // Cortafuegos de créditos: ninguna petición a /api/chat pasa si no toca.
  await pagina.route("**/api/chat", (ruta) => {
    if (!CHAT_REAL || llamadas >= MAX_LLAMADAS) {
      problemas.push(`[${nombre}] se bloqueó una llamada a /api/chat que no estaba prevista`);
      return ruta.abort();
    }
    llamadas++;
    return ruta.continue();
  });

  const abrir = async (consulta) => {
    await pagina.goto(`${BASE}/?${consulta}`, { waitUntil: "networkidle" });
    await pagina.waitForSelector('.mapa__svg[data-listo="si"]');
    await pagina.waitForTimeout(1300); // transiciones de entrada
  };
  const foto = (archivo) => pagina.screenshot({ path: join(SALIDA, `${nombre}-${archivo}.png`) });
  // Espera a que la respuesta n termine: el texto de la última burbuja deja de cambiar.
  const respuestaCompleta = async (n) => {
    let previo = "";
    let quieto = 0;
    for (let i = 0; i < 120; i++) {
      await pagina.waitForTimeout(500);
      const { total, texto } = await pagina.evaluate(() => {
        const burbujas = [...document.querySelectorAll('.burbuja[data-rol="assistant"]')];
        return { total: burbujas.length, texto: document.querySelector(".burbuja__espera") ? "" : (burbujas.at(-1)?.textContent ?? "") };
      });
      if (await pagina.locator(".chat__aviso").count()) return problemas.push(`[${nombre}] el chat mostró un aviso de error en la respuesta ${n}`);
      quieto = total === n && texto && texto === previo ? quieto + 1 : 0;
      if (quieto >= 3) return;
      previo = texto;
    }
    problemas.push(`[${nombre}] la respuesta ${n} del chat no terminó`);
  };

  // 1. Mapa, slider, leyenda y aviso de cruce
  for (const anio of ANIOS) {
    await abrir(`anio=${anio}`);
    await foto(`${anio}`);
  }

  // 2. Panel (lateral en escritorio, hoja inferior en móvil)
  for (const anio of ANIOS) {
    await abrir(`anio=${anio}&comuna=${COMUNA_DE[anio]}`);
    await foto(`${anio}-panel`);
  }

  // 3. Chip de fuente (al pasar el cursor o al tocar) y personaje
  await abrir("anio=2031&comuna=14");
  for (const [i, sufijo] of [[0, "indice"], [2, "ficha"]]) {
    const chip = pagina.locator(".ficha .chip__boton").nth(i);
    await chip.scrollIntoViewIfNeeded();
    if (movil) await chip.tap();
    else await chip.hover();
    await pagina.waitForTimeout(300);
    await foto(`2031-chip-fuente-${sufijo}`);
  }
  await pagina.locator(".personaje").scrollIntoViewIfNeeded();
  await pagina.waitForTimeout(200);
  await foto("2031-personaje");

  // 4. Nombres sobre el mapa y botón "Zona urbana": el zoom solo se mueve con el botón, nunca con el clic.
  const encuadre = () => pagina.evaluate(() => document.querySelector(".mapa__lienzo").style.transform);
  const boton = (n) => pagina.getByRole("button", { name: n, exact: true });
  // Ningún nombre visible puede encimarse con otro ni recibir clics.
  const revisarRotulos = async (vista) => {
    const r = await pagina.evaluate(() => {
      const visibles = [...document.querySelectorAll('.rotulo[data-visible="true"] text')];
      const cajas = visibles.map((t) => ({ texto: t.textContent, c: t.getBoundingClientRect() }));
      const choques = [];
      for (let i = 0; i < cajas.length; i++)
        for (let j = i + 1; j < cajas.length; j++) {
          const [a, b] = [cajas[i].c, cajas[j].c];
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) choques.push(`${cajas[i].texto} / ${cajas[j].texto}`);
        }
      return { n: cajas.length, choques, clics: getComputedStyle(document.querySelector(".rotulo")).pointerEvents };
    });
    if (r.choques.length) problemas.push(`[${nombre}] ${vista}: nombres encimados: ${r.choques.join(", ")}`);
    if (r.clics !== "none") problemas.push(`[${nombre}] ${vista}: los nombres reciben clics`);
    console.log(`  ${nombre} ${vista}: ${r.n} nombres visibles, ${r.choques.length} encimados`);
  };
  await abrir("anio=2031");
  await revisarRotulos("todo Medellín");
  await foto("nombres-todo-medellin");
  const completo = await encuadre();
  await boton("Zona urbana").click();
  await pagina.waitForTimeout(1000);
  await revisarRotulos("zona urbana");
  await foto("zona-urbana-sin-seleccion");
  if ((await encuadre()) === completo) problemas.push(`[${nombre}] "Zona urbana" no cambió el encuadre`);
  await pagina.locator('.comuna[data-codigo="01"]').click();
  await pagina.waitForTimeout(900);
  const vista = await pagina.evaluate(() => document.querySelector(".mapa").dataset.encuadre);
  if (vista !== "urbana") problemas.push(`[${nombre}] elegir una comuna cambió el encuadre a "${vista}"`);
  const antes = await encuadre();
  await boton("Zona urbana").click();
  await pagina.waitForTimeout(1000);
  await revisarRotulos("zona urbana con Popular");
  await foto("zona-urbana-popular");
  const enPopular = await encuadre();
  if (enPopular === antes) problemas.push(`[${nombre}] "Zona urbana" con Popular elegida no acercó`);
  await pagina.locator('.comuna[data-codigo="02"]').click({ timeout: 4000 }).catch(() => problemas.push(`[${nombre}] no se pudo elegir Santa Cruz con el zoom puesto`));
  await pagina.waitForTimeout(800);
  if ((await encuadre()) !== enPopular) problemas.push(`[${nombre}] elegir otra comuna movió el zoom`);
  await boton("Todo Medellín").click();
  await pagina.waitForTimeout(1000);
  await foto("todo-medellin-con-panel");

  // 5. Año sin trama (2024) y reproducción
  await abrir("anio=2024");
  await foto("2024-sin-trama");
  await abrir("anio=2026");
  await pagina.locator(".boton-play").click();
  await pagina.waitForTimeout(1500);
  await foto("reproduciendo");
  const t0 = Date.now();
  await pagina.waitForFunction(() => document.querySelector(".anio")?.textContent?.includes("2050"), null, { timeout: 20000 });
  console.log(`[${nombre}] reproducción 2026→2050 en ${((Date.now() - t0 + 1500) / 1000).toFixed(1)} s`);

  if (!movil) {
    // 5. Globo al pasar el cursor por una comuna
    await abrir("anio=2040");
    await pagina.locator('.comuna[data-codigo="90"]').hover();
    await pagina.waitForTimeout(250);
    await foto("2040-cursor");

    // 6. Escritorio estrecho (1024×768) con panel
    await pagina.setViewportSize({ width: 1024, height: 768 });
    await abrir("anio=2031&comuna=10");
    await foto("1024-2031-panel");
    await pagina.setViewportSize(viewport);
  }

  // 7. Chat real (solo con --chat-real)
  if (CHAT_REAL && !movil) {
    await abrir("anio=2031&comuna=14");
    await pagina.locator(".sugerencia").first().click(); // llamada 1
    await respuestaCompleta(1);
    await foto("2031-chat-real");
    // Se simula que ya van 11 turnos con este personaje: la siguiente pregunta es la número 12.
    await contexto.addCookies([{ name: "m2040_turnos", value: encodeURIComponent(JSON.stringify({ "14-2030": 11 })), domain: new URL(BASE).hostname, path: "/api/chat", httpOnly: true, sameSite: "Lax" }]);
    await pagina.locator("#chat-mensaje").fill("¿Y quién lo acompaña en el día a día?");
    await pagina.locator(".redactor__enviar").click(); // llamada 2
    await respuestaCompleta(2);
    await pagina.waitForSelector(".redactor__cierre", { timeout: 5000 }).catch(() => problemas.push("[escritorio] no apareció la despedida en el turno 12"));
    await foto("2031-chat-real-despedida");
  }
  if (CHAT_REAL && movil) {
    await abrir("anio=2050&comuna=11");
    await pagina.locator(".sugerencia").first().tap(); // llamada 3
    await respuestaCompleta(1);
    await foto("2050-chat-real");
  }

  await contexto.close();
}
await navegador.close();

if (CHAT_REAL) console.log(`Llamadas reales a /api/chat: ${llamadas} de ${MAX_LLAMADAS}`);
console.log(problemas.length ? `PROBLEMAS (${problemas.length}):\n${[...new Set(problemas)].join("\n")}` : "Sin errores ni advertencias de consola.");
console.log(`Capturas en ${SALIDA}`);
