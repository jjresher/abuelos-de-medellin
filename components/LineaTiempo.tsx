"use client";

import { Pause, Play } from "@phosphor-icons/react";

interface Props {
  anio: number;
  min: number;
  max: number;
  cruce: number | null;
  reproduciendo: boolean;
  onAnio: (anio: number) => void;
  onAlternar: () => void;
}

export default function LineaTiempo({ anio, min, max, cruce, reproduciendo, onAnio, onAlternar }: Props) {
  const pct = (a: number) => ((a - min) / (max - min)) * 100;
  const decadas: number[] = [];
  for (let a = Math.ceil(min / 10) * 10; a <= max; a += 10) decadas.push(a);

  return (
    <div className="linea">
      <button type="button" className="boton-play" onClick={onAlternar} aria-label={reproduciendo ? "Pausar" : `Reproducir de ${min} a ${max}`}>
        {reproduciendo ? <Pause weight="fill" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}
      </button>
      <div className="linea__pista" style={{ "--avance": `${pct(anio)}%` } as React.CSSProperties}>
        <div className="linea__riel" aria-hidden="true">
          <div className="linea__relleno" />
          {decadas.map((d) => (
            <span key={d} className="linea__decada" style={{ left: `${pct(d)}%` }} data-pasada={d <= anio}>
              <i />
              <b>{d}</b>
            </span>
          ))}
          {cruce !== null && (
            <span className="linea__cruce" style={{ left: `${pct(cruce)}%` }} data-pasado={anio >= cruce}>
              <i />
              <b>cruce</b>
            </span>
          )}
        </div>
        <label className="oculto" htmlFor="control-anio">
          Año
        </label>
        <input
          id="control-anio"
          className="linea__control"
          type="range"
          min={min}
          max={max}
          step={1}
          value={anio}
          onChange={(e) => onAnio(Number(e.target.value))}
          aria-valuetext={`Año ${anio}`}
        />
      </div>
    </div>
  );
}
