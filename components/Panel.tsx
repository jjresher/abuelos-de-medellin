"use client";

import { X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { UMBRAL, colorDe, decimal, entero, flexible } from "@/lib/escala";
import type { ClaveFicha, Dato, FichaTerritorio, Personaje, Punto, SerieTerritorio } from "@/lib/tipos";

import { type Hilo, useChat } from "./Chat";
import ChipFuente, { RotuloEstimado } from "./ChipFuente";
import Tendencia from "./Tendencia";

// Orden de preferencia de los datos de la ficha. Se muestran los 6 primeros que tengan valor.
const CAMPOS: { clave: ClaveFicha; rotulo: string; valor: (d: Dato & { valor: number }) => string }[] = [
  { clave: "personas_por_hogar", rotulo: "Personas por hogar", valor: (d) => decimal(d.valor) },
  { clave: "estrato_predominante", rotulo: "Estrato predominante", valor: (d) => entero(d.valor) },
  { clave: "pobreza_multidimensional", rotulo: "Pobreza multidimensional", valor: (d) => `${decimal(d.valor)} %` },
  { clave: "equipamientos_salud", rotulo: "Equipamientos de salud", valor: (d) => entero(d.valor) },
  { clave: "estaciones_metro", rotulo: "Estaciones de metro", valor: (d) => entero(d.valor) },
  { clave: "pct_area_amenaza_alta", rotulo: "Suelo en amenaza alta (ladera)", valor: (d) => `${decimal(d.valor)} %` },
  { clave: "imcv", rotulo: "Calidad de vida, IMCV (0 a 100)", valor: (d) => flexible(d.valor) },
  { clave: "equipamientos_asistencia_social", rotulo: "Equipamientos de asistencia social", valor: (d) => entero(d.valor) },
];
const MAX_DATOS = 6;

interface Props {
  territorio: SerieTerritorio;
  punto: Punto;
  ficha: FichaTerritorio | undefined;
  personaje: Personaje | undefined;
  decada: number;
  anio: number;
  hilo: Hilo;
  actualizarHilo: (cambio: (h: Hilo) => Hilo) => void;
  onCerrar: () => void;
}

export default function Panel({ territorio, punto, ficha, personaje, decada, anio, hilo, actualizarHilo, onCerrar }: Props) {
  const [amplio, setAmplio] = useState(false);
  const cuerpo = useRef<HTMLDivElement>(null);
  const [pie, setPie] = useState<HTMLDivElement | null>(null);

  // Al cambiar de comuna, la ficha vuelve arriba.
  useEffect(() => {
    cuerpo.current?.scrollTo({ top: 0 });
  }, [territorio.codigo]);

  const datos = ficha
    ? CAMPOS.filter((c) => typeof ficha[c.clave]?.valor === "number").slice(0, MAX_DATOS)
    : [];
  const etiqueta = territorio.tipo === "comuna" ? `Comuna ${Number(territorio.codigo)}` : `Corregimiento ${territorio.codigo}`;
  const pct65 = punto.pob_total > 0 ? (100 * punto.pob_65_mas) / punto.pob_total : null;
  const masMayores = punto.indice >= UMBRAL;

  return (
    <aside className="panel" aria-label={`Ficha de ${territorio.nombre}`} data-amplio={amplio}>
      <button type="button" className="panel__asa" onClick={() => setAmplio((v) => !v)} aria-label={amplio ? "Reducir el panel" : "Ampliar el panel"}>
        <i aria-hidden="true" />
      </button>

      <header className="panel__cab">
        <div>
          <p className="panel__tipo">{etiqueta}</p>
          <h2 className="panel__nombre">{territorio.nombre}</h2>
        </div>
        <button type="button" className="boton-icono" onClick={onCerrar} aria-label="Cerrar la ficha">
          <X weight="bold" aria-hidden="true" />
        </button>
      </header>

      <div className="panel__cuerpo" ref={cuerpo}>
        <section className="ficha" aria-label="Ficha de la comuna">
          <div className="indice">
            <div className="indice__cifra">
              <span className="indice__muestra" style={{ background: colorDe(punto.indice) }} data-trama={punto.estado === "estimado"} aria-hidden="true" />
              <strong>{decimal(punto.indice)}</strong>
            </div>
            <div className="indice__texto">
              <p>
                personas de 65 años o más por cada 100 menores de 15, en <b>{anio}</b>
              </p>
              <p className="indice__meta">
                {punto.estado === "estimado" && <RotuloEstimado />}
                <ChipFuente fuente={punto.fuente} vigencia={String(punto.anio)} estado={punto.estado} />
              </p>
            </div>
          </div>

          <Tendencia serie={territorio.serie} anio={anio} cruce={territorio.anio_cruce} />
          <p className="ficha__lectura">
            {masMayores ? "Aquí ya hay más personas mayores que niños" : "Aquí todavía hay más niños que personas mayores"}
            {territorio.anio_cruce !== null ? ` (cruza ${UMBRAL} en ${territorio.anio_cruce}).` : "."}
          </p>

          <dl className="datos">
            <div className="dato dato--ancho">
              <dt>Población de 65 años o más</dt>
              <dd>
                <strong>{entero(punto.pob_65_mas)}</strong>
                {pct65 !== null && <span className="dato__extra">{decimal(pct65)} % de sus habitantes</span>}
                <span className="dato__meta">
                  {punto.estado === "estimado" && <RotuloEstimado />}
                  <ChipFuente fuente={punto.fuente} vigencia={String(punto.anio)} estado={punto.estado} />
                </span>
              </dd>
            </div>
            {datos.map((c) => {
              const d = ficha![c.clave] as Dato & { valor: number };
              return (
                <div className="dato" key={c.clave}>
                  <dt>{c.rotulo}</dt>
                  <dd>
                    <strong>{c.valor(d)}</strong>
                    <span className="dato__meta">
                      {d.estado === "estimado" && <RotuloEstimado />}
                      <ChipFuente fuente={d.fuente} vigencia={d.vigencia} estado={d.estado} />
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>

        {personaje ? (
          <>
            <section className="personaje" aria-label="Personaje">
              <p className="personaje__etiqueta">Personaje ficticio basado en datos</p>
              <div className="personaje__cab">
                <span className="personaje__inicial" aria-hidden="true">
                  {personaje.nombre.charAt(0)}
                </span>
                <div>
                  <h3 className="personaje__nombre">{personaje.nombre}</h3>
                  <p className="personaje__meta">
                    {personaje.edad} años, {territorio.nombre}, hacia {decada}
                  </p>
                </div>
              </div>
              <blockquote className="personaje__frase">«{personaje.frase}»</blockquote>
              <dl className="personaje__lineas">
                <div>
                  <dt>Vive</dt>
                  <dd>{personaje.vive_con}</dd>
                </div>
                <div>
                  <dt>Vive de</dt>
                  <dd>{personaje.de_que_vive}</dd>
                </div>
                <div>
                  <dt>Salud</dt>
                  <dd>{personaje.salud_cerca}</dd>
                </div>
                <div>
                  <dt>Se mueve</dt>
                  <dd>{personaje.como_se_mueve}</dd>
                </div>
                <div>
                  <dt>Un día</dt>
                  <dd>{personaje.un_dia}</dd>
                </div>
              </dl>
            </section>
            <ConChat key={`${territorio.codigo}-${decada}`} codigo={territorio.codigo} decada={decada} personaje={personaje} hilo={hilo} actualizar={actualizarHilo} destino={pie} />
          </>
        ) : (
          <p className="personaje__vacio">Todavía no hay un personaje para esta comuna en la década de {decada}.</p>
        )}
      </div>
      <div className="panel__pie" ref={setPie} />
    </aside>
  );
}

/** El hilo va dentro del scroll de la ficha; el redactor se monta en el pie fijo del panel. */
function ConChat({ destino, ...props }: Parameters<typeof useChat>[0] & { destino: HTMLElement | null }) {
  const { hiloUI, redactorUI } = useChat(props);
  return (
    <>
      {hiloUI}
      {destino && createPortal(redactorUI, destino)}
    </>
  );
}
