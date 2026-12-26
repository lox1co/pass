"use client";

import { useState } from "react";
import type { DashboardView } from "@/application/metrics/GetDashboard";
import { ApiClient } from "../shared/api";
import { FormError } from "../shared/fields";
import { plural } from "../shared/format";
import { useAction } from "../shared/useAction";
import { ActivityTable } from "./ActivityTable";
import { VisitsChart } from "./VisitsChart";

const PERIODS = [7, 30, 90] as const;

const Tile = ({ label, value, note }: { label: string; value: number; note: string }) => (
  <div className="tile">
    <span>{label}</span>
    <strong>{value.toLocaleString("es")}</strong>
    <small>{note}</small>
  </div>
);

export const Dashboard = ({ slug, timeZone, initial }: { slug: string; timeZone: string; initial: DashboardView }) => {
  const [view, setView] = useState(initial);
  const { pending, error, run } = useAction();
  const load = async (days: number) => {
    setView(await new ApiClient(slug).get<DashboardView>(`admin/dashboard?days=${days}`));
  };
  const { totals, regulars } = view;

  return (
    <div className="stack loose">
      <div className="row between">
        <h1>Resumen</h1>
        <div className="segmented" role="group" aria-label="Periodo">
          {PERIODS.map((days) => (
            <button
              key={days}
              aria-pressed={view.days === days}
              disabled={pending}
              onClick={() => void run(() => load(days))}
            >
              {days} días
            </button>
          ))}
        </div>
      </div>
      <FormError error={error} />
      <div className="tiles">
        <Tile label="Visitas" value={totals.visits} note={`en ${view.days} días`} />
        <Tile
          label="Clientes fijos"
          value={regulars.count}
          note={`${regulars.minVisits}+ visitas en ${plural(regulars.windowDays, "día", "días")}`}
        />
        <Tile
          label="Recomendados"
          value={totals.referredCustomers}
          note={`de ${plural(totals.newCustomers, "cliente nuevo", "clientes nuevos")}`}
        />
        <Tile label="Premios entregados" value={totals.redemptions} note={`en ${view.days} días`} />
      </div>
      <section className="panel">
        <VisitsChart daily={view.daily} />
      </section>
      <p className="muted">
        {plural(totals.totalCustomers, "cliente registrado", "clientes registrados")} en total ·{" "}
        {plural(totals.validatedReferrals, "referido con compra", "referidos con compra")} y{" "}
        {plural(totals.bonusStamps, "sello de bono", "sellos de bono")} en {view.days} días
      </p>
      <ActivityTable slug={slug} timeZone={timeZone} activity={view.activity} onChange={() => load(view.days)} />
    </div>
  );
};
