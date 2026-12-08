// ÚNICO punto de carga de datos de la app (página y /api/chat).
// Lee los datos reales de data/. Para volver a los de prueba (scripts/mock.mjs) basta con
// cambiar "data/" por "data/mock/" en las cuatro rutas de abajo. Nada más en la app conoce la ruta.
import serieJson from "@/data/serie.json";
import fichasJson from "@/data/fichas.json";
import geoJson from "@/data/comunas.geo.json";
import personajesJson from "@/data/personajes.json";

import type { Datos, Fichas, GeoComunas, Personajes, Serie } from "./tipos";

const serie = serieJson as unknown as Serie;
const fichas = fichasJson as unknown as Fichas;
const geo = geoJson as unknown as GeoComunas;
const personajes = personajesJson as unknown as Personajes;

// Se deduce de los propios datos, así el rótulo "Datos de prueba" desaparece solo
// cuando lleguen los reales y nunca se cuela un mock sin avisar.
const esMock = serie.ciudad.serie.some((p) => p.fuente.includes("MOCK"));

export function cargarDatos(): Datos {
  return { serie, fichas, geo, personajes, esMock };
}
