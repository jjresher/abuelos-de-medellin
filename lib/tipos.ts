// Tipos que reflejan docs/contrato-datos.md (versión 1). Si el contrato cambia, se cambia aquí.
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";

export type Estado = "observado" | "interpolado" | "estimado";
export type Tipo = "comuna" | "corregimiento";

export interface Punto {
  anio: number;
  pob_total: number;
  pob_65_mas: number;
  pob_menor_15: number;
  indice: number;
  estado: Estado;
  fuente: string;
}

export interface SerieTerritorio {
  codigo: string;
  nombre: string;
  tipo: Tipo;
  anio_cruce: number | null;
  serie: Punto[];
}

export interface Serie {
  version: number;
  generado: string;
  metodo: string;
  anios: number[];
  ciudad: { codigo: "MED"; nombre: string; anio_cruce: number | null; serie: Punto[] };
  territorios: SerieTerritorio[];
}

export interface Dato {
  valor: number | null;
  unidad: string;
  fuente: string;
  vigencia: string;
  estado: Estado;
}

export const CLAVES_FICHA = [
  "personas_por_hogar",
  "estrato_predominante",
  "imcv",
  "pobreza_multidimensional",
  "equipamientos_salud",
  "equipamientos_asistencia_social",
  "estaciones_metro",
  "pct_area_amenaza_alta",
] as const;
export type ClaveFicha = (typeof CLAVES_FICHA)[number];

export type FichaTerritorio = { nombre: string } & Record<ClaveFicha, Dato>;

export interface Fichas {
  version: number;
  territorios: Record<string, FichaTerritorio>;
}

export interface Personaje {
  nombre: string;
  edad: number;
  sexo: "mujer" | "hombre";
  vive_con: string;
  de_que_vive: string;
  salud_cerca: string;
  como_se_mueve: string;
  un_dia: string;
  frase: string;
  datos_usados: string[];
}

export interface Personajes {
  version: number;
  modelo: string;
  generado: string;
  decadas: number[];
  territorios: Record<string, Record<string, Personaje>>;
}

export interface PropsComuna {
  codigo: string;
  nombre: string;
  tipo: Tipo;
}
export type FeatureComuna = Feature<Polygon | MultiPolygon, PropsComuna>;
export type GeoComunas = FeatureCollection<Polygon | MultiPolygon, PropsComuna>;

export interface Datos {
  serie: Serie;
  fichas: Fichas;
  geo: GeoComunas;
  personajes: Personajes;
  /** true mientras algún valor de la serie venga de data/mock (fuente "MOCK"). */
  esMock: boolean;
}

export interface Mensaje {
  role: "user" | "assistant";
  content: string;
}
