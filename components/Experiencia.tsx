"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { decadaDe, decimal } from "@/lib/escala";
import type { Datos, Punto } from "@/lib/tipos";

import { HILO_VACIO, type Hilo } from "./Chat";
import Leyenda from "./Leyenda";
import LineaTiempo from "./LineaTiempo";
import Mapa, { type Encuadre } from "./Mapa";
import Panel from "./Panel";

const PASO_MS = 215; // 50 pasos, unos 12 segundos contando la pausa del cruce
const PAUSA_CRUCE_MS = 1300;

export default function Experiencia({ serie, fichas, geo, personajes, esMock }: Datos) {
  const min = serie.anios[0];
  const max = serie.anios[serie.anios.length - 1];
  const cruce = serie.ciudad.anio_cruce; // sale de serie.json, nunca se escribe a mano

  const [anio, setAnio] = useState(min);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  // El encuadre solo cambia con los botones: elegir una comuna en el mapa nunca mueve el zoom.
  const [encuadre, setEncuadre] = useState<Encuadre>({ tipo: "municipio" });
  const [yaEligio, setYaEligio] = useState(false);
  const [hilos, setHilos] = useState<Record<string, Hilo>>({});

  // Enlaces directos (y capturas): ?anio=2031&comuna=14&vista=urbana
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const a = Number(q.get("anio"));
    if (Number.isInteger(a) && a >= min && a <= max) setAnio(a);
    const c = q.get("comuna");
    const valida = c !== null && serie.territorios.some((t) => t.codigo === c);
    if (valida) {
      setSeleccion(c);
      setYaEligio(true);
    }
    if (q.get("vista") === "urbana") setEncuadre(valida ? { tipo: "territorio", codigo: c } : { tipo: "urbana" });
  }, [min, max, serie.territorios]);

  // Reproducción: un año por paso, con una pausa breve en el año del cruce.
  useEffect(() => {
    if (!reproduciendo) return;
    if (anio >= max) {
      setReproduciendo(false);
      return;
    }
    // La pausa solo aplica si se llega al cruce reproduciendo, no si se arranca desde ahí.
    const espera = anio === cruce && anio !== arranque.current ? PAUSA_CRUCE_MS : PASO_MS;
    const id = window.setTimeout(() => setAnio((a) => Math.min(max, a + 1)), espera);
    return () => window.clearTimeout(id);
  }, [reproduciendo, anio, max, cruce]);

  const arranque = useRef<number | null>(null);
  const alternar = useCallback(() => {
    if (reproduciendo) {
      setReproduciendo(false);
      return;
    }
    const desde = anio >= max ? min : anio; // al final del recorrido, vuelve a empezar
    arranque.current = desde;
    setAnio(desde);
    setReproduciendo(true);
  }, [reproduciendo, anio, max, min]);

  const elegirAnio = useCallback((a: number) => {
    setReproduciendo(false);
    setAnio(a);
  }, []);

  const elegirComuna = useCallback((codigo: string) => {
    setSeleccion(codigo);
    setYaEligio(true);
  }, []);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const escribiendo = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "BUTTON" || el.getAttribute("role") === "button");
      if (e.key === "Escape") setSeleccion(null);
      else if (e.key === " " && !escribiendo) {
        e.preventDefault();
        alternar();
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [alternar]);

  const i = anio - min;
  const ciudad = serie.ciudad.serie[i];
  const valores = useMemo(() => {
    const v: Record<string, Punto> = {};
    for (const t of serie.territorios) v[t.codigo] = t.serie[i];
    return v;
  }, [serie.territorios, i]);
  // Tramo de años en que ninguna comuna es estimada (sale de la serie; la leyenda lo cuenta).
  const publicado = useMemo<[number, number] | null>(() => {
    const limpios = serie.anios.filter((_, k) => serie.territorios.every((t) => t.serie[k].estado !== "estimado"));
    const seguidos = limpios.length > 0 && limpios[limpios.length - 1] - limpios[0] === limpios.length - 1;
    return seguidos ? [limpios[0], limpios[limpios.length - 1]] : null;
  }, [serie]);

  const yaCruzo = cruce !== null && anio >= cruce;
  const territorio = seleccion ? serie.territorios.find((t) => t.codigo === seleccion) : undefined;
  const decada = decadaDe(anio);
  const claveHilo = `${seleccion}-${decada}`;

  return (
    <div className="app" data-panel={territorio ? "abierto" : "cerrado"}>
      <main className="escenario">
        <div className="rejilla">
          <header className="cab">
            <h1 className="cab__marca">
              Medellín <span>2040</span>
            </h1>
            <p className="cab__lema">Cómo envejece la ciudad, comuna por comuna.</p>
            {esMock && (
              <p className="cab__mock" title="Cifras falsas para construir la interfaz. No usar en la demo.">
                Datos de prueba
              </p>
            )}
          </header>

          <p className="anio" aria-live="off">
            <span className="oculto">Año </span>
            {anio}
          </p>

          <section className="ciudad" aria-label="Medellín en el año elegido">
            <p className="ciudad__cifra">
              <strong>{decimal(ciudad.indice)}</strong>
              <span>
                personas de 65 años o más por cada 100 menores de 15 en Medellín
                {ciudad.estado === "estimado" ? " (estimado)" : ""}
              </span>
            </p>
          </section>

          <div className="zona-aviso" aria-live="polite">
            {yaCruzo && (
              <p className="aviso" key={cruce}>
                Desde {cruce} hay más personas mayores que niños en Medellín
              </p>
            )}
          </div>

          <LineaTiempo anio={anio} min={min} max={max} cruce={cruce} reproduciendo={reproduciendo} onAnio={elegirAnio} onAlternar={alternar} />

          <div className="zona-mapa" data-pista={yaEligio ? "no" : "si"}>
            <Mapa geo={geo} valores={valores} seleccion={seleccion} onSeleccion={elegirComuna} encuadre={encuadre} />
            <div className="vistas" role="group" aria-label="Encuadre del mapa">
              <button type="button" aria-pressed={encuadre.tipo === "municipio"} onClick={() => setEncuadre({ tipo: "municipio" })}>
                Todo Medellín
              </button>
              {/* Acerca a la comuna elegida o, si no hay ninguna, a las 16 comunas. Volver a oprimirlo reencuadra. */}
              <button
                type="button"
                aria-pressed={encuadre.tipo !== "municipio"}
                title={territorio ? `Acercar a ${territorio.nombre}` : "Acercar a las 16 comunas"}
                onClick={() => setEncuadre(seleccion ? { tipo: "territorio", codigo: seleccion } : { tipo: "urbana" })}
              >
                Zona urbana
              </button>
            </div>
            {!yaEligio && <p className="pista">Elige una comuna para conocer a quien vive allí</p>}
          </div>

          <Leyenda indiceCiudad={ciudad.indice} publicado={publicado} />
        </div>
      </main>

      {territorio && (
        <Panel
          key="panel"
          territorio={territorio}
          punto={territorio.serie[i]}
          ficha={fichas.territorios[territorio.codigo]}
          personaje={personajes.territorios[territorio.codigo]?.[String(decada)]}
          decada={decada}
          anio={anio}
          hilo={hilos[claveHilo] ?? HILO_VACIO}
          actualizarHilo={(cambio) => setHilos((h) => ({ ...h, [claveHilo]: cambio(h[claveHilo] ?? HILO_VACIO) }))}
          onCerrar={() => setSeleccion(null)}
        />
      )}
    </div>
  );
}

