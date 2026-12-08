"use client";

import { geoMercator, geoPath } from "d3-geo";
import polylabel from "polylabel";
import { useEffect, useMemo, useRef, useState } from "react";

import { colorDe, decimal } from "@/lib/escala";
import type { FeatureComuna, GeoComunas, Punto } from "@/lib/tipos";

/** A qué se ajusta el mapa. Lo fija el botón de encuadre, nunca el clic en una comuna. */
export type Encuadre = { tipo: "municipio" } | { tipo: "urbana" } | { tipo: "territorio"; codigo: string };
type Caja = [[number, number], [number, number]];
type Punto2 = [number, number];

const ANCHO_BASE = 1000;
// Proporción media ancho/alto de un carácter de la fuente de los rótulos (para estimar cuánto ocupan).
const ANCHO_CARACTER = 0.57;
const ALTO_LINEA = 1.1;

interface Props {
  geo: GeoComunas;
  /** Punto del año actual por código de territorio. */
  valores: Record<string, Punto>;
  seleccion: string | null;
  onSeleccion: (codigo: string) => void;
  encuadre: Encuadre;
}

const areaAnillo = (anillo: Punto2[]) => {
  let a = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) a += anillo[j][0] * anillo[i][1] - anillo[i][0] * anillo[j][1];
  return Math.abs(a / 2);
};

/** ¿El punto cae dentro del polígono (anillo exterior menos huecos)? Regla par-impar. */
function estaDentro(x: number, y: number, anillos: Punto2[][]): boolean {
  let dentro = false;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i];
      const [xj, yj] = anillo[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
  }
  return dentro;
}

/** Distancia de un punto al borde del polígono. */
function distanciaAlBorde(x: number, y: number, anillos: Punto2[][]): number {
  let minima = Infinity;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [ax, ay] = anillo[j];
      const dx = anillo[i][0] - ax;
      const dy = anillo[i][1] - ay;
      const largo = dx * dx + dy * dy;
      const t = largo === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / largo));
      const d = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
      if (d < minima) minima = d;
    }
  }
  return Math.sqrt(minima);
}

/**
 * Dónde puede ir el rótulo de un territorio, sobre su polígono proyectado más grande.
 * El primer candidato es el polo de inaccesibilidad (polylabel): el punto interior más alejado
 * del borde, que a diferencia del centroide nunca cae fuera en las formas cóncavas. Los demás son
 * puntos interiores holgados, por si un nombre ancho acomoda mejor en otra parte del polígono.
 */
function anclaDe(f: FeatureComuna, proyectar: (c: Punto2) => Punto2 | null) {
  const poligonos = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let anillos: Punto2[][] = [];
  let mayor = -1;
  for (const poligono of poligonos) {
    const proyectado = poligono.map((anillo) => anillo.map((c) => proyectar(c as Punto2) ?? ([0, 0] as Punto2)));
    const area = areaAnillo(proyectado[0]);
    if (area > mayor) {
      mayor = area;
      anillos = proyectado;
    }
  }
  const polo = polylabel(anillos, 0.25);
  const radio = polo.distance;

  const xs = anillos[0].map((p) => p[0]);
  const ys = anillos[0].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const N = 14;
  const otros: { x: number; y: number; d: number }[] = [];
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const x = x0 + ((x1 - x0) * i) / N;
      const y = y0 + ((y1 - y0) * j) / N;
      if (!estaDentro(x, y, anillos)) continue;
      const d = distanciaAlBorde(x, y, anillos);
      if (d >= radio * 0.45) otros.push({ x, y, d });
    }
  }
  otros.sort((a, b) => b.d - a.d);
  return { x: polo[0], y: polo[1], radio, anillos, candidatos: [{ x: polo[0], y: polo[1] }, ...otros.slice(0, 28)] };
}

/** Parte un nombre en dos líneas por el espacio más cercano a la mitad. */
function enDosLineas(nombre: string): string[] | null {
  const espacios = [...nombre.matchAll(/ /g)].map((m) => m.index);
  if (!espacios.length) return null;
  const corte = espacios.reduce((a, b) => (Math.abs(b - nombre.length / 2) < Math.abs(a - nombre.length / 2) ? b : a));
  return [nombre.slice(0, corte), nombre.slice(corte + 1)];
}

interface Opcion {
  lineas: string[];
  tam: number;
  abreviado?: boolean;
}

/** Formas de escribir el nombre, de la más cómoda a la más compacta. */
function opcionesDe(nombre: string): Opcion[] {
  const dos = enDosLineas(nombre);
  return dos
    ? [{ lineas: [nombre], tam: 12 }, { lineas: dos, tam: 11.5 }, { lineas: dos, tam: 10.5 }, { lineas: [nombre], tam: 10 }, { lineas: dos, tam: 9.5 }]
    : [{ lineas: [nombre], tam: 12 }, { lineas: [nombre], tam: 10.5 }, { lineas: [nombre], tam: 9.5 }];
}

const medidas = (o: Opcion) => ({
  ancho: Math.max(...o.lineas.map((l) => l.length)) * o.tam * ANCHO_CARACTER + 5,
  alto: o.lineas.length * o.tam * ALTO_LINEA + 3,
});

type CajaPantalla = [number, number, number, number];
const seTocan = (a: CajaPantalla, b: CajaPantalla) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
// Largos (px de pantalla) y giros (radianes, respecto a "hacia afuera") que se prueban para una línea guía.
const GUIAS = [30, 44, 60, 78];
const GIROS = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35];
// Con más guías que estas el mapa se enreda: todas las comunas pasan a llevar su número (queda uniforme).
const MAX_GUIAS = 6;

interface Rotulo {
  codigo: string;
  /** Posición en pantalla del punto de anclaje. */
  x: number;
  y: number;
  /** Desplazamiento del texto respecto al ancla; distinto de cero = lleva línea guía. */
  dx: number;
  dy: number;
  opcion: Opcion | null;
}

export default function Mapa({ geo, valores, seleccion, onSeleccion, encuadre }: Props) {
  // La proyección se ajusta una sola vez al GeoJSON, en un lienzo base. El encuadre en pantalla
  // (vista completa o zoom) es un transform sobre ese lienzo, que se anima con CSS.
  const base = useMemo(() => {
    const proyeccion = geoMercator().fitWidth(ANCHO_BASE, geo);
    const trazo = geoPath(proyeccion).digits(1);
    const urbanas: GeoComunas = { ...geo, features: geo.features.filter((f) => f.properties.tipo === "comuna") };
    return {
      formas: geo.features.map((f) => ({
        ...f.properties,
        d: trazo(f) ?? "",
        caja: trazo.bounds(f) as Caja,
        ancla: anclaDe(f, (c) => proyeccion(c)),
        opciones: opcionesDe(f.properties.nombre),
      })),
      cajas: { municipio: trazo.bounds(geo) as Caja, urbana: trazo.bounds(urbanas) as Caja },
    };
  }, [geo]);

  const marco = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = marco.current;
    if (!el) return;
    const medir = () => setTam({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const encaje = useMemo(() => {
    if (!tam || tam.w < 10 || tam.h < 10) return null;
    const territorio = encuadre.tipo === "territorio" ? base.formas.find((f) => f.codigo === encuadre.codigo) : undefined;
    const [[x0, y0], [x1, y1]] = territorio ? territorio.caja : encuadre.tipo === "urbana" ? base.cajas.urbana : base.cajas.municipio;
    // Al acercar a un territorio se deja aire alrededor para que se vean sus vecinos.
    const margen = territorio ? Math.max(28, Math.min(tam.w, tam.h) * 0.2) : encuadre.tipo === "urbana" ? 10 : Math.min(28, tam.w * 0.04);
    // En la disposición apilada (misma medida que la container query de 860px) el selector de vista y la
    // nota flotan sobre el borde superior del mapa: se les deja una franja libre.
    const arriba = tam.w <= 860 ? 40 : 0;
    const k = Math.min((tam.w - 2 * margen) / (x1 - x0), (tam.h - arriba - 2 * margen) / (y1 - y0));
    return { k, arriba, tx: (tam.w - k * (x0 + x1)) / 2, ty: arriba + (tam.h - arriba - k * (y0 + y1)) / 2 };
  }, [tam, base, encuadre]);

  // Rótulos: van en pantalla (no dentro del lienzo escalado), así conservan su tamaño con cualquier zoom.
  const rotulos = useMemo<Rotulo[]>(() => {
    if (!encaje || !tam) return [];
    const { k, tx, ty, arriba } = encaje;
    // Un rótulo cortado por el borde (o tapado por el selector de vista) no se lee: o va entero o no va.
    const aLaVista = (c: CajaPantalla) => c[0] >= 2 && c[1] >= arriba + 2 && c[2] <= tam.w - 2 && c[3] <= tam.h - 2;
    const aPantalla = (p: { x: number; y: number }) => ({ x: tx + k * p.x, y: ty + k * p.y });
    const cajaEn = (x: number, y: number, o: Opcion): CajaPantalla => {
      const { ancho, alto } = medidas(o);
      return [x - ancho / 2, y - alto / 2, x + ancho / 2, y + alto / 2];
    };
    const ocupadas: CajaPantalla[] = [];
    const listos = new Map<string, Rotulo>();
    const pendientes: typeof base.formas = [];

    // 1. El nombre completo dentro de su propio polígono: así no puede encimarse con otro.
    for (const f of base.formas) {
      let puesto: Rotulo | null = null;
      for (const opcion of f.opciones) {
        const { ancho, alto } = medidas(opcion);
        // Medio ancho y medio alto en unidades del lienzo, con una pequeña tolerancia en los bordes.
        const a = (ancho * 0.44) / k;
        const h = (alto * 0.42) / k;
        for (const c of f.ancla.candidatos) {
          const cabe = [[-a, -h], [0, -h], [a, -h], [-a, 0], [a, 0], [-a, h], [0, h], [a, h], [-a / 2, -h], [a / 2, -h], [-a / 2, h], [a / 2, h]].every(([ox, oy]) =>
            estaDentro(c.x + ox, c.y + oy, f.ancla.anillos),
          );
          if (!cabe) continue;
          const p = aPantalla(c);
          if (!aLaVista(cajaEn(p.x, p.y, opcion))) continue;
          puesto = { codigo: f.codigo, ...p, dx: 0, dy: 0, opcion };
          ocupadas.push(cajaEn(p.x, p.y, opcion));
          break;
        }
        if (puesto) break;
      }
      if (puesto) listos.set(f.codigo, puesto);
      else pendientes.push(f);
    }

    // 2. Los que no caben enteros en su polígono, del más holgado al más estrecho: el nombre compacto
    //    centrado (sobresale un poco, pero sin tocar otro rótulo) y, si no hay sitio, con una línea guía
    //    que sale hacia afuera de la zona urbana.
    pendientes.sort((a, b) => b.ancla.radio - a.ancla.radio);
    const comunas = base.formas.filter((f) => f.tipo === "comuna");
    const centro = aPantalla({
      x: comunas.reduce((t, f) => t + f.ancla.x, 0) / Math.max(1, comunas.length),
      y: comunas.reduce((t, f) => t + f.ancla.y, 0) / Math.max(1, comunas.length),
    });
    const libre = (caja: CajaPantalla) => aLaVista(caja) && !ocupadas.some((o) => seTocan(caja, o));
    const anclas = pendientes.map((f) => ({ codigo: f.codigo, ...aPantalla(f.ancla) }));
    const conGuia: Rotulo[] = [];
    const sinSitio: typeof base.formas = [];
    for (const f of pendientes) {
      const opcion = f.opciones[f.opciones.length - 1];
      const p = aPantalla(f.ancla);
      // Fuera del encuadre: se queda sin rótulo y no cuenta como "sin sitio".
      if (!aLaVista([p.x - 6, p.y - 6, p.x + 6, p.y + 6])) continue;
      const centrado = f.ancla.candidatos.slice(0, 6).map(aPantalla).find((c) => libre(cajaEn(c.x, c.y, opcion)));
      if (centrado) {
        ocupadas.push(cajaEn(centrado.x, centrado.y, opcion));
        listos.set(f.codigo, { codigo: f.codigo, ...centrado, dx: 0, dy: 0, opcion });
        continue;
      }
      const haciaAfuera = Math.atan2(p.y - centro.y, p.x - centro.x);
      const desvio = GUIAS.flatMap((r) => GIROS.map((giro) => [r * Math.cos(haciaAfuera + giro), r * Math.sin(haciaAfuera + giro)] as Punto2)).find(([dx, dy]) => {
        const caja = cajaEn(p.x + dx, p.y + dy, opcion);
        // Con aire alrededor, para que no se lea pegado al nombre vecino.
        if (!libre([caja[0] - 5, caja[1] - 5, caja[2] + 5, caja[3] + 5])) return false;
        // Un nombre desplazado no puede caer sobre el punto de anclaje de otra comuna: se leería como suyo.
        if (anclas.some((o) => o.codigo !== f.codigo && o.x > caja[0] - 3 && o.x < caja[2] + 3 && o.y > caja[1] - 3 && o.y < caja[3] + 3)) return false;
        // La guía tampoco puede pasar por encima de otro nombre.
        return [0.15, 0.3, 0.45, 0.6].every((t) => libre([p.x + dx * t - 2, p.y + dy * t - 2, p.x + dx * t + 2, p.y + dy * t + 2]));
      });
      if (!desvio) {
        sinSitio.push(f);
        continue;
      }
      ocupadas.push(cajaEn(p.x + desvio[0], p.y + desvio[1], opcion));
      // La propia guía también ocupa sitio, para que no la crucen otros nombres ni otras guías.
      for (const t of [0, 0.2, 0.4, 0.6]) ocupadas.push([p.x + desvio[0] * t - 3, p.y + desvio[1] * t - 3, p.x + desvio[0] * t + 3, p.y + desvio[1] * t + 3]);
      const r: Rotulo = { codigo: f.codigo, ...p, dx: desvio[0], dy: desvio[1], opcion };
      listos.set(f.codigo, r);
      conGuia.push(r);
    }

    // 3. Si son demasiadas las comunas sin sitio (mapa pequeño, como en el móvil), todas llevan su número:
    //    es como se las conoce ("la 13") y el mapa queda uniforme. Los corregimientos conservan su nombre.
    const comunasSinNombre = conGuia.filter((r) => base.formas.find((f) => f.codigo === r.codigo)?.tipo === "comuna").length + sinSitio.filter((f) => f.tipo === "comuna").length;
    if (comunasSinNombre > MAX_GUIAS || sinSitio.some((f) => f.tipo === "comuna")) {
      for (const f of base.formas) {
        if (f.tipo !== "comuna") continue;
        const p = aPantalla(f.ancla);
        if (!aLaVista([p.x - 8, p.y - 8, p.x + 8, p.y + 8])) {
          listos.delete(f.codigo);
          continue;
        }
        listos.set(f.codigo, { codigo: f.codigo, ...p, dx: 0, dy: 0, opcion: { lineas: [String(Number(f.codigo))], tam: k < 0.3 ? 9.5 : 11, abreviado: true } });
      }
    }
    return base.formas.map((f) => listos.get(f.codigo) ?? { codigo: f.codigo, ...aPantalla(f.ancla), dx: 0, dy: 0, opcion: null });
  }, [encaje, base, tam]);
  const hayAbreviados = rotulos.some((r) => r.opcion?.abreviado);

  // El transform solo se anima después del primer encaje (si no, el mapa entraría deslizándose).
  const [animable, setAnimable] = useState(false);
  const encajado = encaje !== null;
  useEffect(() => {
    if (!encajado) return;
    const id = window.setTimeout(() => setAnimable(true), 120);
    return () => window.clearTimeout(id);
  }, [encajado]);

  const [flotante, setFlotante] = useState<{ codigo: string; x: number; y: number } | null>(null);
  const [foco, setFoco] = useState<string | null>(null);
  const resaltado = flotante?.codigo ?? foco;
  const formaDe = (codigo: string | null) => base.formas.find((f) => f.codigo === codigo);
  const fResaltada = formaDe(resaltado);
  const fSeleccion = formaDe(seleccion);
  const fFlotante = formaDe(flotante?.codigo ?? null);
  const k = encaje?.k ?? 1;

  return (
    <div className="mapa" ref={marco} data-encuadre={encuadre.tipo}>
      <svg
        className="mapa__svg"
        role="group"
        aria-label="Mapa de las 21 comunas y corregimientos de Medellín. Elige una para ver su ficha."
        data-listo={encaje ? "si" : "no"}
      >
        <defs>
          {/* Trama de "estimado": dos hilos (claro y oscuro) para que se lea sobre cualquier color. */}
          <pattern id="trama-estimado" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform={`scale(${(1 / k).toFixed(4)}) rotate(45)`}>
            <rect x="0" y="0" width="1.1" height="7" fill="#fff" fillOpacity="0.38" />
            <rect x="1.1" y="0" width="1.1" height="7" fill="#1d1b2c" fillOpacity="0.18" />
          </pattern>
        </defs>
        <g
          className="mapa__lienzo"
          data-animable={animable}
          style={
            encaje
              ? ({ transform: `translate(${encaje.tx.toFixed(1)}px, ${encaje.ty.toFixed(1)}px) scale(${encaje.k.toFixed(4)})`, "--k": encaje.k.toFixed(3) } as React.CSSProperties)
              : undefined
          }
        >
          <g className="mapa__sombra">
            {base.formas.map((f) => {
              const p = valores[f.codigo];
              return (
                <path
                  key={f.codigo}
                  className="comuna"
                  d={f.d}
                  style={{ fill: p ? colorDe(p.indice) : "#d9dce4" }}
                  role="button"
                  tabIndex={0}
                  aria-pressed={seleccion === f.codigo}
                  aria-label={`${f.nombre}. Índice de envejecimiento ${p ? decimal(p.indice) : "sin dato"}${p?.estado === "estimado" ? ", estimado" : ""}.`}
                  data-codigo={f.codigo}
                  onClick={() => onSeleccion(f.codigo)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSeleccion(f.codigo);
                    }
                  }}
                  onFocus={(e) => setFoco(e.currentTarget.matches(":focus-visible") ? f.codigo : null)}
                  onBlur={() => setFoco(null)}
                  onPointerMove={(e) => {
                    if (e.pointerType !== "mouse" || !marco.current) return;
                    const r = marco.current.getBoundingClientRect();
                    setFlotante({ codigo: f.codigo, x: e.clientX - r.left, y: e.clientY - r.top });
                  }}
                  onPointerLeave={() => setFlotante(null)}
                />
              );
            })}
          </g>
          <g aria-hidden="true">
            {base.formas.map((f) => (
              <path key={f.codigo} className="comuna__trama" d={f.d} data-visible={valores[f.codigo]?.estado === "estimado"} />
            ))}
          </g>
          {fResaltada && fResaltada.codigo !== seleccion && <path className="comuna__borde comuna__borde--foco" d={fResaltada.d} aria-hidden="true" />}
          {fSeleccion && (
            <>
              {/* Halo claro bajo el borde: la selección se ve también sobre los tonos más oscuros. */}
              <path className="comuna__borde comuna__borde--halo" d={fSeleccion.d} aria-hidden="true" />
              <path className="comuna__borde comuna__borde--seleccion" d={fSeleccion.d} aria-hidden="true" />
            </>
          )}
        </g>

        {/* Nombres: no reciben clics (pointer-events: none) y llevan halo para leerse sobre cualquier color. */}
        <g className="mapa__rotulos" aria-hidden="true" data-animable={animable}>
          {rotulos.map((r) => {
            const lineas = r.opcion?.lineas ?? [];
            const tamLetra = r.opcion?.tam ?? 10;
            const conGuia = r.dx !== 0 || r.dy !== 0;
            return (
              <g key={r.codigo} className="rotulo" data-visible={r.opcion !== null} data-abreviado={r.opcion?.abreviado === true} style={{ transform: `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)` }}>
                {conGuia && (
                  <>
                    <line className="rotulo__guia rotulo__guia--halo" x1={0} y1={0} x2={r.dx} y2={r.dy} />
                    <line className="rotulo__guia" x1={0} y1={0} x2={r.dx} y2={r.dy} />
                    <circle className="rotulo__punto" r={2.2} />
                  </>
                )}
                <text style={{ fontSize: tamLetra }}>
                  {lineas.map((linea, i) => (
                    <tspan key={i} x={r.dx} y={r.dy + ((i - (lineas.length - 1) / 2) * ALTO_LINEA + 0.35) * tamLetra}>
                      {linea}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {hayAbreviados && <p className="mapa__nota">1 a 16: número de comuna</p>}

      {flotante && fFlotante && valores[fFlotante.codigo] && tam && (
        <div
          className="flotante"
          role="presentation"
          style={{ left: Math.min(Math.max(flotante.x, 96), tam.w - 96), top: flotante.y }}
          data-abajo={flotante.y < 90}
        >
          <strong>{fFlotante.nombre}</strong>
          <span>
            Índice {decimal(valores[fFlotante.codigo].indice)}
            {valores[fFlotante.codigo].estado === "estimado" ? " (estimado)" : ""}
          </span>
        </div>
      )}
    </div>
  );
}
