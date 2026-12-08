declare module "polylabel" {
  /** Polo de inaccesibilidad: el punto interior más alejado del borde. `distance` es ese radio. */
  export default function polylabel(poligono: number[][][], precision?: number): [number, number] & { distance: number };
}
