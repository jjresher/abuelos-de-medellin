// Genera los datos de prueba en data/mock/ siguiendo docs/contrato-datos.md (§6).
// Uso: node scripts/mock.mjs
// - comunas.geo.json sale de vendor-ref (solo lectura) simplificado con mapshaper.
// - serie.json, fichas.json y personajes.json son FALSOS: fuente "MOCK".
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, statSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { geoArea } from "d3-geo";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ORIGEN = join(RAIZ, "vendor-ref/public/data/geo/comunas.geojson");
const SALIDA = join(RAIZ, "data/mock");
const HOY = new Date().toISOString().slice(0, 10);
mkdirSync(SALIDA, { recursive: true });

const TERRITORIOS = [
  ["01", "Popular", "comuna"],
  ["02", "Santa Cruz", "comuna"],
  ["03", "Manrique", "comuna"],
  ["04", "Aranjuez", "comuna"],
  ["05", "Castilla", "comuna"],
  ["06", "Doce de Octubre", "comuna"],
  ["07", "Robledo", "comuna"],
  ["08", "Villa Hermosa", "comuna"],
  ["09", "Buenos Aires", "comuna"],
  ["10", "La Candelaria", "comuna"],
  ["11", "Laureles Estadio", "comuna"],
  ["12", "La América", "comuna"],
  ["13", "San Javier", "comuna"],
  ["14", "El Poblado", "comuna"],
  ["15", "Guayabal", "comuna"],
  ["16", "Belén", "comuna"],
  ["50", "San Sebastián de Palmitas", "corregimiento"],
  ["60", "San Cristóbal", "corregimiento"],
  ["70", "Altavista", "corregimiento"],
  ["80", "San Antonio de Prado", "corregimiento"],
  ["90", "Santa Elena", "corregimiento"],
].map(([codigo, nombre, tipo]) => ({ codigo, nombre, tipo }));
const POR_CODIGO = new Map(TERRITORIOS.map((t) => [t.codigo, t]));

// RNG determinista para que el mock no cambie entre corridas.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const escribir = (nombre, obj) => {
  const ruta = join(SALIDA, nombre);
  writeFileSync(ruta, JSON.stringify(obj));
  return statSync(ruta).size;
};

// ───────────────────────── 1. comunas.geo.json ─────────────────────────
function geo() {
  const tmp = join(SALIDA, ".tmp-geo.json");
  execFileSync(
    "npx",
    [
      "mapshaper", ORIGEN,
      "-filter", 'CODIGO !== "SN01" && CODIGO !== "SN02"',
      "-simplify", "40%", "keep-shapes",
      "-clean",
      "-filter-fields", "CODIGO",
      // gj2008 = anillos exteriores en sentido horario, lo que espera d3-geo.
      "-o", "precision=0.00001", "gj2008", "geojson-type=FeatureCollection", tmp,
    ],
    { cwd: RAIZ, stdio: ["ignore", "ignore", "inherit"] },
  );
  const crudo = JSON.parse(readFileSync(tmp, "utf8"));
  rmSync(tmp);

  const invertir = (geom) => {
    const anillos = (pol) => pol.map((anillo) => anillo.slice().reverse());
    return geom.type === "Polygon"
      ? { ...geom, coordinates: anillos(geom.coordinates) }
      : { ...geom, coordinates: geom.coordinates.map(anillos) };
  };

  const features = crudo.features
    .map((f) => {
      const t = POR_CODIGO.get(f.properties.CODIGO);
      if (!t) throw new Error(`Código inesperado en el GeoJSON: ${f.properties.CODIGO}`);
      let geometry = f.geometry;
      // Verificación del contrato: d3.geoArea < 2π. Si no, se invierte el giro.
      if (geoArea({ type: "Feature", geometry }) > 2 * Math.PI) geometry = invertir(geometry);
      if (geoArea({ type: "Feature", geometry }) > 2 * Math.PI) throw new Error(`Giro inválido: ${t.codigo}`);
      return { type: "Feature", properties: { codigo: t.codigo, nombre: t.nombre, tipo: t.tipo }, geometry };
    })
    .sort((a, b) => a.properties.codigo.localeCompare(b.properties.codigo));

  if (features.length !== 21) throw new Error(`Se esperaban 21 features, hay ${features.length}`);
  const bytes = escribir("comunas.geo.json", { type: "FeatureCollection", features });
  if (bytes >= 150 * 1024) throw new Error(`comunas.geo.json pesa ${bytes} B (límite 150 KB)`);
  return { features: features.length, kb: +(bytes / 1024).toFixed(1) };
}

// ───────────────────────── 2. serie.json ─────────────────────────
// [índice 2000, índice 2050, población 2000, crecimiento anual, % menores de 15 en 2000 y en 2050]
const PERFIL = {
  "01": [9, 128, 118000, 0.004, 0.33, 0.15],
  "02": [10, 139, 96000, 0.003, 0.32, 0.15],
  "03": [12, 158, 142000, 0.004, 0.31, 0.14],
  "04": [16, 196, 151000, 0.002, 0.28, 0.13],
  "05": [18, 214, 139000, 0.002, 0.27, 0.13],
  "06": [13, 171, 176000, 0.003, 0.3, 0.14],
  "07": [14, 162, 148000, 0.009, 0.3, 0.14],
  "08": [12, 153, 121000, 0.005, 0.31, 0.14],
  "09": [17, 203, 128000, 0.003, 0.28, 0.13],
  "10": [30, 301, 79000, 0.002, 0.2, 0.1],
  "11": [42, 388, 113000, 0.001, 0.17, 0.09],
  "12": [36, 342, 89000, 0.001, 0.19, 0.1],
  "13": [12, 149, 124000, 0.005, 0.31, 0.14],
  "14": [34, 351, 92000, 0.008, 0.18, 0.09],
  "15": [22, 243, 81000, 0.003, 0.25, 0.12],
  "16": [26, 274, 178000, 0.003, 0.23, 0.11],
  "50": [20, 177, 4100, 0.006, 0.28, 0.14],
  "60": [11, 127, 31000, 0.028, 0.32, 0.16],
  "70": [10, 121, 19000, 0.016, 0.33, 0.16],
  "80": [10, 133, 42000, 0.027, 0.32, 0.16],
  "90": [18, 172, 10500, 0.012, 0.28, 0.14],
};
// Territorios cuyo mock va "estimado" en toda la serie (para probar el patrón del mapa).
const SIEMPRE_ESTIMADO = new Set(["03", "13", "50", "60", "70", "80", "90"]);
const estadoMock = (codigo, anio) => {
  if (SIEMPRE_ESTIMADO.has(codigo) || anio > 2035) return "estimado";
  return anio === 2005 || anio === 2018 ? "observado" : "interpolado";
};
const indice = (p65, p15) => Math.round((1000 * p65) / p15) / 10;
const cruce = (serie) => serie.find((p) => p.indice >= 100)?.anio ?? null;

function serie() {
  const anios = Array.from({ length: 51 }, (_, i) => 2000 + i);
  const territorios = TERRITORIOS.map((t) => {
    const [b0, b1, p0, g, s0, s1] = PERFIL[t.codigo];
    const i0 = b0 * 1.1, i1 = b1 * 1.3; // calibrado para que la ciudad cruce 100 hacia 2031
    const rnd = mulberry32(Number(t.codigo) * 7919);
    const puntos = anios.map((anio) => {
      const k = (anio - 2000) / 50;
      // Curva en S suave: el envejecimiento se acelera hacia la mitad del periodo.
      const s = k * k * (3 - 2 * k) * 0.55 + k * 0.45;
      const idx = i0 * Math.pow(i1 / i0, s) * (1 + (rnd() - 0.5) * 0.012);
      const pob_total = Math.round(p0 * Math.pow(1 + g, anio - 2000));
      const pob_menor_15 = Math.round(pob_total * (s0 + (s1 - s0) * k));
      const pob_65_mas = Math.round((pob_menor_15 * idx) / 100);
      return {
        anio, pob_total, pob_65_mas, pob_menor_15,
        indice: indice(pob_65_mas, pob_menor_15),
        estado: estadoMock(t.codigo, anio),
        fuente: "MOCK",
      };
    });
    return { ...t, anio_cruce: cruce(puntos), serie: puntos };
  });

  // La ciudad es la suma de los territorios, así el mock es coherente.
  const serieCiudad = anios.map((anio, i) => {
    const suma = (k) => territorios.reduce((acc, t) => acc + t.serie[i][k], 0);
    const pob_65_mas = suma("pob_65_mas");
    const pob_menor_15 = suma("pob_menor_15");
    return {
      anio, pob_total: suma("pob_total"), pob_65_mas, pob_menor_15,
      indice: indice(pob_65_mas, pob_menor_15),
      estado: estadoMock("MED", anio),
      fuente: "MOCK",
    };
  });

  const salida = {
    version: 1,
    generado: HOY,
    metodo: "B",
    anios,
    ciudad: { codigo: "MED", nombre: "Medellín", anio_cruce: cruce(serieCiudad), serie: serieCiudad },
    territorios,
  };
  const bytes = escribir("serie.json", salida);
  return { salida, kb: +(bytes / 1024).toFixed(1) };
}

// ───────────────────────── 3. fichas.json ─────────────────────────
function fichas() {
  const dato = (valor, unidad, vigencia, estado = "observado") =>
    valor === null
      ? { valor: null, unidad, fuente: "SIN-DATO", vigencia, estado }
      : { valor, unidad, fuente: "MOCK", vigencia, estado };
  const territorios = {};
  for (const t of TERRITORIOS) {
    const rnd = mulberry32(Number(t.codigo) * 104729);
    const entre = (a, b, dec = 0) => +(a + rnd() * (b - a)).toFixed(dec);
    const rural = t.tipo === "corregimiento";
    const acomodado = ["11", "12", "14", "16"].includes(t.codigo);
    const estrato = acomodado ? (t.codigo === "14" ? 6 : t.codigo === "11" ? 5 : 4) : rural ? 2 : Math.round(entre(1.4, 3.4));
    territorios[t.codigo] = {
      nombre: t.nombre,
      personas_por_hogar: dato(entre(acomodado ? 2.3 : 2.9, acomodado ? 2.8 : 3.7, 1), "personas", "2023"),
      estrato_predominante: dato(estrato, "estrato", "2023"),
      // Un hueco a propósito: la interfaz debe ocultar los campos sin dato.
      imcv: dato(t.codigo === "50" ? null : entre(acomodado ? 61 : 34, acomodado ? 76 : 52, 1), "puntos", "2023", "estimado"),
      pobreza_multidimensional: dato(entre(acomodado ? 1.8 : 9.3, acomodado ? 5.6 : 27.4, 1), "%", "2019–2021"),
      equipamientos_salud: dato(Math.round(entre(rural ? 1 : 3, rural ? 4 : 17)), "equipamientos", "2022"),
      equipamientos_asistencia_social: dato(Math.round(entre(0, rural ? 3 : 9)), "equipamientos", "2022"),
      estaciones_metro: dato(rural ? 0 : Math.round(entre(0, 5)), "estaciones", "2024"),
      pct_area_amenaza_alta: dato(entre(acomodado ? 1.2 : 6.4, rural ? 38.7 : 24.9, 1), "%", "2014", "estimado"),
    };
  }
  const bytes = escribir("fichas.json", { version: 1, territorios });
  return { kb: +(bytes / 1024).toFixed(1) };
}

// ───────────────────────── 4. personajes.json ─────────────────────────
function personajes() {
  const MUJERES = ["Marleny", "Luz Dary", "Blanca Nubia", "Rosalba", "Ofelia", "Gilma", "Aracelly", "Fabiola", "Consuelo", "Amparo", "Noelia", "Dora Inés", "Gloria Elena", "Olga Lucía"];
  const HOMBRES = ["Gildardo", "Hernando", "Octavio", "Aníbal", "Libardo", "Jairo", "Efraín", "Ramiro", "Arturo", "Horacio", "Fabio", "Rodrigo"];
  const APELLIDOS = ["Ospina", "Restrepo", "Zapata", "Cardona", "Arango", "Londoño", "Betancur", "Giraldo", "Montoya", "Agudelo", "Castaño", "Vélez", "Echeverri", "Jaramillo", "Muñoz", "Tabares"];
  const VIVE_CON = {
    mujer: ["con su esposo y una hija", "con su hija y dos nietos", "con una hermana viuda", "sola, con una sobrina que pasa los domingos", "con su nieta, que estudia de noche", "sola; los hijos viven fuera del país"],
    hombre: ["con su esposa y un hijo", "con su esposa y un nieto", "con un hermano menor", "solo, en la casa donde crió a los hijos", "con su hija y el yerno", "solo; una vecina le deja el almuerzo"],
  };
  const DE_QUE_VIVE = ["de una pensión de salario mínimo", "de lo que le giran los hijos cada mes", "del arriendo de la pieza del segundo piso", "de una tienda pequeña en la sala de la casa", "del subsidio de adulto mayor y de coser por encargo", "de media pensión y de lo que deja la venta de arepas"];
  const SALUD = ["el centro de salud queda a tres cuadras, en loma", "va al hospital en bus, cuarenta minutos", "la visita una enfermera del programa barrial cada quince días", "tiene el puesto de salud cerca, pero las citas se demoran", "pide las citas por teléfono y un nieto la acompaña", "el médico más cercano está bajando al centro"];
  const MOVILIDAD = ["a pie y en bus; las escalas ya le pesan", "en metrocable hasta la estación y de ahí en metro", "en el colectivo del barrio, que la deja en la puerta", "camina poco; para lo demás pide un carro", "en bus alimentador, con la tarjeta de adulto mayor", "casi no sale de las cuatro cuadras de siempre"];
  const UN_DIA = ["Madruga a regar las matas, hace el almuerzo para tres y por la tarde se sienta en el corredor a saludar.", "Abre la tienda a las seis, cierra a mediodía para la siesta y por la noche ve el noticiero.", "Lleva al nieto al colegio, pasa por la legumbrería y juega dominó con los vecinos después de las cuatro.", "Camina hasta la iglesia, toma tinto con las amigas del grupo y vuelve antes de que caiga el aguacero.", "Desayuna despacio, llama a la hija que vive lejos y dedica la tarde a la costura.", "Sale poco: riega el antejardín, oye radio y espera la visita de los jueves."];
  const FRASE = ["Aquí uno envejece en compañía, así sea de los vecinos.", "Esta loma me la sé de memoria, pero ya no me la subo igual.", "Antes la cuadra era de niños; ahora somos puros viejos.", "Yo de este barrio no me voy sino con los pies por delante.", "Los hijos se fueron, pero la casa se quedó conmigo.", "Uno no se jubila de cuidar: cambia de a quién."];
  const DECADAS = [2000, 2010, 2020, 2030, 2040, 2050];
  const territorios = {};
  for (const t of TERRITORIOS) {
    territorios[t.codigo] = {};
    DECADAS.forEach((decada, d) => {
      const rnd = mulberry32(Number(t.codigo) * 31 + decada);
      const de = (lista) => lista[Math.floor(rnd() * lista.length)];
      const sexo = rnd() < 0.62 ? "mujer" : "hombre";
      const adaptar = (s) => (sexo === "hombre" ? s.replace(/\bla (visita|acompaña|deja)\b/g, "lo $1").replace("sola", "solo") : s);
      territorios[t.codigo][String(decada)] = {
        nombre: `${de(sexo === "mujer" ? MUJERES : HOMBRES)} ${de(APELLIDOS)}`,
        edad: 65 + Math.floor(rnd() * 28),
        sexo,
        // En el mock, los hogares se achican con las décadas para que el cambio de personaje se note.
        vive_con: VIVE_CON[sexo][Math.min(5, Math.floor(d * 0.8 + rnd() * 1.6))],
        de_que_vive: de(DE_QUE_VIVE),
        salud_cerca: adaptar(de(SALUD)),
        como_se_mueve: adaptar(de(MOVILIDAD)),
        un_dia: de(UN_DIA),
        frase: de(FRASE),
        datos_usados: ["personas_por_hogar", "estrato_predominante", "equipamientos_salud", "estaciones_metro", "indice"],
      };
    });
  }
  const bytes = escribir("personajes.json", { version: 1, modelo: "MOCK", generado: HOY, decadas: DECADAS, territorios });
  return { kb: +(bytes / 1024).toFixed(1), total: TERRITORIOS.length * DECADAS.length };
}

const g = geo();
const s = serie();
const f = fichas();
const p = personajes();
const en = (a) => s.salida.ciudad.serie.find((x) => x.anio === a).indice;
console.log(`comunas.geo.json  ${g.features} features, ${g.kb} KB`);
console.log(`serie.json        ${s.kb} KB · cruce ciudad: ${s.salida.ciudad.anio_cruce} · índice 2000/2031/2050: ${en(2000)}/${en(2031)}/${en(2050)}`);
console.log(`                  cruces por territorio: ${s.salida.territorios.map((t) => `${t.codigo}:${t.anio_cruce}`).join(" ")}`);
console.log(`                  índice máx: ${Math.max(...s.salida.territorios.flatMap((t) => t.serie.map((x) => x.indice)))}`);
console.log(`fichas.json       ${f.kb} KB`);
console.log(`personajes.json   ${p.kb} KB, ${p.total} personajes`);
