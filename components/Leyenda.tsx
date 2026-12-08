import { PARADAS, UMBRAL, colorDe, gradienteLeyenda, posicionEnLeyenda } from "@/lib/escala";

const GRADIENTE = gradienteLeyenda();
const ULTIMA = PARADAS[PARADAS.length - 1];

interface Props {
  indiceCiudad: number;
  /** Años (desde, hasta) en los que ninguna comuna es estimada; null si no hay un tramo así. */
  publicado: [number, number] | null;
}

export default function Leyenda({ indiceCiudad, publicado }: Props) {
  return (
    <section className="leyenda" aria-label="Leyenda del mapa">
      <p className="leyenda__titulo">
        Índice de envejecimiento
        <span>Personas de 65 años o más por cada 100 menores de 15</span>
      </p>
      <div className="leyenda__barra" style={{ background: GRADIENTE }}>
        <span className="leyenda__ciudad" style={{ left: `${posicionEnLeyenda(indiceCiudad) * 100}%` }}>
          Medellín
        </span>
        <span className="leyenda__umbral" style={{ left: `${posicionEnLeyenda(UMBRAL) * 100}%` }} aria-hidden="true" />
      </div>
      <div className="leyenda__marcas" aria-hidden="true">
        {PARADAS.map((p) => (
          <span key={p} style={{ left: `${posicionEnLeyenda(p) * 100}%` }} data-umbral={p === UMBRAL}>
            {p}
            {p === ULTIMA ? "+" : ""}
          </span>
        ))}
      </div>
      <p className="leyenda__nota">
        <strong>Desde {UMBRAL}</strong> hay más personas mayores que niños.
      </p>
      <p className="leyenda__nota leyenda__nota--trama">
        <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
          <defs>
            <pattern id="trama-leyenda" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="1.1" height="7" fill="#fff" fillOpacity="0.38" />
              <rect x="1.1" width="1.1" height="7" fill="#1d1b2c" fillOpacity="0.18" />
            </pattern>
          </defs>
          <rect width="22" height="14" rx="3" fill={colorDe(70)} />
          <rect width="22" height="14" rx="3" fill="url(#trama-leyenda)" />
        </svg>
        <span>
          <strong>Con trama:</strong> valor estimado con un modelo.
          {publicado ? ` Por comuna, la fuente solo publica de ${publicado[0]} a ${publicado[1]}.` : ""}
        </span>
      </p>
    </section>
  );
}
