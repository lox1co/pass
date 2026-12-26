"use client";

import { useState } from "react";
import type { DailyVisits } from "@/application/ports/metrics";
import { formatDay, plural } from "../shared/format";

const WIDTH = 720;
const HEIGHT = 200;
const LEFT = 32;
const BASE = 172;
const TOP = 12;

const niceMax = (max: number): number => {
  if (max <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((factor) => factor * magnitude).find((value) => value >= max) ?? max;
};

const column = (x: number, y: number, width: number): string => {
  const radius = Math.min(4, width / 2, BASE - y);
  return `M${x},${BASE}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + width - radius}Q${x + width},${y} ${x + width},${y + radius}V${BASE}Z`;
};

export const VisitsChart = ({ daily }: { daily: readonly DailyVisits[] }) => {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...daily.map((day) => day.visits)));
  const band = (WIDTH - LEFT) / daily.length;
  const width = Math.min(24, Math.max(2, band - Math.max(2, band * 0.3)));
  const y = (value: number) => BASE - (value / max) * (BASE - TOP);
  const labelEvery = Math.ceil(daily.length / 6);
  const selected = active === null ? undefined : daily[active];

  return (
    <figure className="chart">
      <figcaption className="row between">
        <h2>Visitas por día</h2>
        <span className="chart-readout" aria-live="polite">
          {selected && (
            <>
              <strong>{plural(selected.visits, "visita", "visitas")}</strong> · {formatDay(selected.date)}
            </>
          )}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        tabIndex={0}
        role="img"
        aria-label="Columnas con las visitas de cada día. Usa las flechas para recorrerlas."
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (step === undefined) return;
          event.preventDefault();
          setActive((current) =>
            current === null ? daily.length - 1 : Math.min(daily.length - 1, Math.max(0, current + step)),
          );
        }}
      >
        {[max / 2, max].map((tick) => (
          <g key={tick}>
            <line x1={LEFT} x2={WIDTH} y1={y(tick)} y2={y(tick)} className="grid-line" />
            <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {daily.map((day, index) => {
          const x = LEFT + index * band;
          return (
            <g key={day.date} onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)}>
              <rect x={x} y={0} width={band} height={BASE} className={active === index ? "hit active" : "hit"} />
              {day.visits > 0 && <path d={column(x + (band - width) / 2, y(day.visits), width)} className="bar" />}
              {(daily.length - 1 - index) % labelEvery === 0 && (
                <text
                  x={index === daily.length - 1 ? WIDTH : x + band / 2}
                  y={HEIGHT - 8}
                  textAnchor={index === daily.length - 1 ? "end" : "middle"}
                >
                  {formatDay(day.date)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={LEFT} x2={WIDTH} y1={BASE} y2={BASE} className="base-line" />
      </svg>
      <details>
        <summary>Ver como tabla</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Día</th>
                <th scope="col">Visitas</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((day) => (
                <tr key={day.date}>
                  <td>{formatDay(day.date)}</td>
                  <td>{day.visits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
};
