import { UMBRAL, colorDe } from "@/lib/escala";
import type { Punto } from "@/lib/tipos";

const W = 320;
const H = 78;
const M = { arriba: 8, abajo: 16, izq: 2, der: 30 };

/** Mini gráfico del índice de la comuna en todo el periodo. Línea punteada = tramo estimado. */
export default function Tendencia({ serie, anio, cruce }: { serie: Punto[]; anio: number; cruce: number | null }) {
  const a0 = serie[0].anio;
  const a1 = serie[serie.length - 1].anio;
  const tope = Math.max(UMBRAL * 1.25, ...serie.map((p) => p.indice));
  const x = (a: number) => M.izq + ((a - a0) / (a1 - a0)) * (W - M.izq - M.der);
  const y = (v: number) => H - M.abajo - (v / tope) * (H - M.arriba - M.abajo);

  // Tramos consecutivos con el mismo tipo de trazo (estimado o no).
  const tramos: { estimado: boolean; puntos: Punto[] }[] = [];
  serie.forEach((p, i) => {
    const estimado = p.estado === "estimado";
    const ultimo = tramos[tramos.length - 1];
    if (!ultimo || ultimo.estimado !== estimado) {
      tramos.push({ estimado, puntos: i > 0 ? [serie[i - 1], p] : [p] });
    } else {
      ultimo.puntos.push(p);
    }
  });
  const actual = serie.find((p) => p.anio === anio) ?? serie[0];

  return (
    <svg className="tendencia" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolución del índice entre ${a0} y ${a1}${cruce ? `. Cruza ${UMBRAL} en ${cruce}` : ""}.`}>
      <line className="tendencia__umbral" x1={M.izq} x2={W - M.der} y1={y(UMBRAL)} y2={y(UMBRAL)} />
      <text className="tendencia__texto" x={W - M.der + 5} y={y(UMBRAL) + 3.5}>
        {UMBRAL}
      </text>
      {tramos.map((t, i) => (
        <polyline
          key={i}
          className="tendencia__linea"
          data-estimado={t.estimado}
          points={t.puntos.map((p) => `${x(p.anio).toFixed(1)},${y(p.indice).toFixed(1)}`).join(" ")}
        />
      ))}
      <line className="tendencia__cursor" x1={x(anio)} x2={x(anio)} y1={M.arriba - 4} y2={H - M.abajo} />
      <circle cx={x(anio)} cy={y(actual.indice)} r="4.5" fill={colorDe(actual.indice)} stroke="#1d1b2c" strokeWidth="1.5" />
      <text className="tendencia__texto" x={M.izq} y={H - 3}>
        {a0}
      </text>
      <text className="tendencia__texto" x={W - M.der} y={H - 3} textAnchor="end">
        {a1}
      </text>
    </svg>
  );
}
