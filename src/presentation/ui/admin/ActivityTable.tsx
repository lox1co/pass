"use client";

import { type FormEvent, useState } from "react";
import type { VoidOutcome } from "@/application/loyalty/VoidStamp";
import type { DashboardView } from "@/application/metrics/GetDashboard";
import { ApiClient } from "../shared/api";
import { Field, FormError } from "../shared/fields";
import { EVENT_LABELS, formatMoment, signed } from "../shared/format";
import { useAction } from "../shared/useAction";

interface Props {
  readonly slug: string;
  readonly timeZone: string;
  readonly activity: DashboardView["activity"];
  readonly onChange: () => Promise<void>;
}

const BONUS_MESSAGES: Readonly<Record<VoidOutcome["referralBonus"], string>> = {
  none: "Sello anulado.",
  reverted: "Sello anulado. También se retiró el bono de quien invitó.",
  kept_already_spent: "Sello anulado. El bono de quien invitó se conserva porque ya lo gastó.",
};

export const ActivityTable = ({ slug, timeZone, activity, onChange }: Props) => {
  const { pending, error, run, clearError } = useAction();
  const [target, setTarget] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const open = (id: string | null) => {
    clearError();
    setMessage(null);
    setTarget(id);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason"));
    void run(async () => {
      const outcome = await new ApiClient(slug).send<VoidOutcome>("POST", "admin/voids", { stampId: target, reason });
      setTarget(null);
      setMessage(BONUS_MESSAGES[outcome.referralBonus]);
      await onChange();
    });
  };

  return (
    <section className="panel stack">
      <h2>Movimientos recientes</h2>
      {message && (
        <p className="notice good" role="status">
          {message}
        </p>
      )}
      {activity.length === 0 && <p className="muted">Los sellos y canjes aparecerán aquí.</p>}
      <ul className="activity">
        {activity.map((entry) => (
          <li key={entry.id} className={entry.voided ? "voided" : undefined}>
            <span>
              <b>{entry.customerName}</b> · {EVENT_LABELS[entry.type]}
              {entry.detail && `: ${entry.detail}`}
              <small>
                {formatMoment(entry.occurredAt, timeZone)} · {entry.staffName}
                {entry.voided && " · Anulado"}
              </small>
            </span>
            <span className="row">
              <strong>{signed(entry.delta)}</strong>
              {entry.type === "STAMP_ADDED" && !entry.voided && (
                <button
                  className="small"
                  onClick={() => open(entry.id)}
                  aria-label={`Anular sello de ${entry.customerName}`}
                >
                  Anular
                </button>
              )}
            </span>
            {target === entry.id && (
              <form className="inline-form" onSubmit={submit}>
                <Field label="Motivo de la anulación" name="reason" required minLength={3} maxLength={200} autoFocus error={error} />
                <button className="danger" disabled={pending}>
                  Anular sello
                </button>
                <button type="button" onClick={() => open(null)}>
                  Cancelar
                </button>
                <FormError error={error} fields={["reason"]} />
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
