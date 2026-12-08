"use client";

import { useRef, useState } from "react";

import type { Estado } from "@/lib/tipos";

const ANCHO_GLOBO = 264;

/** Chip de fuente: al pasar el cursor, enfocar o tocar muestra el ID de la fuente y su vigencia. */
export default function ChipFuente({ fuente, vigencia, estado }: { fuente: string; vigencia: string; estado: Estado }) {
  const [fijo, setFijo] = useState(false);
  const [lado, setLado] = useState<"izq" | "der">("izq");
  const [abajo, setAbajo] = useState(false);
  const raiz = useRef<HTMLSpanElement>(null);

  // El globo se abre hacia donde quepa dentro del panel (que recorta lo que se sale).
  const ubicar = () => {
    const el = raiz.current;
    const marco = el?.closest(".panel__cuerpo");
    if (!el || !marco) return;
    const r = el.getBoundingClientRect();
    const m = marco.getBoundingClientRect();
    setLado(r.left + ANCHO_GLOBO > m.right - 8 ? "der" : "izq");
    setAbajo(r.top - m.top < 96);
  };

  return (
    <span className="chip" ref={raiz} data-fijo={fijo} data-lado={lado} data-abajo={abajo} onPointerEnter={ubicar}>
      <button
        type="button"
        className="chip__boton"
        aria-label={`Fuente ${fuente.split("+").join(" más ")}. Vigencia: ${vigencia}. Dato ${estado}.`}
        aria-expanded={fijo}
        onFocus={ubicar}
        onClick={() => {
          ubicar();
          setFijo((v) => !v);
        }}
        onBlur={() => setFijo(false)}
      >
        fuente
      </button>
      <span className="chip__globo" role="tooltip">
        {/* Un valor puede combinar fuentes: los ID vienen unidos con "+" en orden de peso. */}
        {fuente.split("+").map((id) => (
          <b key={id}>{id}</b>
        ))}
        <span>Vigencia: {vigencia}</span>
        <span>Dato {estado}</span>
      </span>
    </span>
  );
}

/** Rótulo visible para todo valor estimado (regla del proyecto: lo estimado siempre se rotula). */
export function RotuloEstimado() {
  return (
    <span className="rotulo-estimado">
      <i aria-hidden="true" />
      estimado
    </span>
  );
}
