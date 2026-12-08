import { interpolateLab } from "d3-interpolate";
import { scaleLinear } from "d3-scale";

/** Umbral del índice: 100 = tantas personas de 65+ como menores de 15. */
export const UMBRAL = 100;

// Escala secuencial (luminosidad monótona, de mantequilla a ciruela).
// Cada tramo duplica el anterior, así la leyenda se lee igual de bien en 2000 (índices de 11 a 79)
// que en 2050 (de 127 a 806).
export const PARADAS = [0, 50, 100, 200, 400, 800];
export const COLORES = ["#fbe6a6", "#f9a65e", "#ec5f5a", "#b0276f", "#561a6b", "#220b33"];

export const colorDe = scaleLinear<string>()
  .domain(PARADAS)
  .range(COLORES)
  .interpolate(interpolateLab)
  .clamp(true);

/** Posición (0 a 1) de un valor sobre la barra de la leyenda: cada tramo entre paradas ocupa lo mismo. */
export function posicionEnLeyenda(valor: number): number {
  const ultimo = PARADAS.length - 1;
  if (valor <= PARADAS[0]) return 0;
  if (valor >= PARADAS[ultimo]) return 1;
  for (let i = 0; i < ultimo; i++) {
    if (valor <= PARADAS[i + 1]) {
      return (i + (valor - PARADAS[i]) / (PARADAS[i + 1] - PARADAS[i])) / ultimo;
    }
  }
  return 1;
}

/** Gradiente CSS de la leyenda, coherente con posicionEnLeyenda. */
export function gradienteLeyenda(pasosPorTramo = 6): string {
  const ultimo = PARADAS.length - 1;
  const trozos: string[] = [];
  for (let i = 0; i < ultimo; i++) {
    for (let j = 0; j < pasosPorTramo; j++) {
      const t = j / pasosPorTramo;
      const v = PARADAS[i] + (PARADAS[i + 1] - PARADAS[i]) * t;
      trozos.push(`${colorDe(v)} ${(((i + t) / ultimo) * 100).toFixed(2)}%`);
    }
  }
  trozos.push(`${colorDe(PARADAS[ultimo])} 100%`);
  return `linear-gradient(90deg, ${trozos.join(", ")})`;
}

/** Regla de la década del contrato (§4): min(2050, round(a/10)*10), empates hacia arriba. */
export function decadaDe(anio: number): number {
  return Math.min(2050, Math.floor((anio + 5) / 10) * 10);
}

const nfEntero = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0, useGrouping: "always" });
const nfDecimal = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });
const nfFlexible = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1, useGrouping: "always" });

export const entero = (n: number) => nfEntero.format(n);
export const decimal = (n: number) => nfDecimal.format(n);
export const flexible = (n: number) => nfFlexible.format(n);
