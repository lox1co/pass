"use client";

import { useRef, useState } from "react";
import type { StampOutcome } from "@/application/loyalty/AddStamp";
import type { CustomerQuery, StaffCustomerView } from "@/application/loyalty/FindCustomer";
import type { RedeemOutcome } from "@/application/loyalty/RedeemReward";
import { ApiClient, ApiError, newOperationKey } from "../shared/api";
import { FormError, QrImage } from "../shared/fields";
import { formatMoment, plural } from "../shared/format";
import { useAction } from "../shared/useAction";
import { CustomerSearch } from "./CustomerSearch";

interface Recovery {
  readonly qrSvg: string;
  readonly expiresAt: string;
}

const stampMessage = ({ balance, referralBonus }: StampOutcome): string => {
  const total = `Sello marcado. Ahora tiene ${balance}.`;
  if (referralBonus === null) return total;
  return referralBonus > 0
    ? `${total} Quien lo invitó recibió ${plural(referralBonus, "sello", "sellos")}.`
    : `${total} Quien lo invitó ya llegó a su tope del mes.`;
};

export const StaffDesk = ({ slug, timeZone }: { slug: string; timeZone: string }) => {
  const api = new ApiClient(slug);
  const { pending, error, run, clearError } = useAction();
  const [customer, setCustomer] = useState<StaffCustomerView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const operation = useRef<{ path: string; key: string } | null>(null);

  const show = (found: StaffCustomerView | null) => {
    operation.current = null;
    setCustomer(found);
    setMessage(null);
    setRecovery(null);
  };

  const search = (query: CustomerQuery) =>
    run(async () => show(await api.send<StaffCustomerView>("POST", "staff/lookup", query)));

  const perform = <T,>(path: string, target: StaffCustomerView, describe: (outcome: T) => string) =>
    run(async () => {
      setMessage(null);
      if (operation.current?.path !== path) operation.current = { path, key: newOperationKey() };
      const { key } = operation.current;
      try {
        const outcome = await api.send<T>("POST", path, { customerId: target.id, idempotencyKey: key });
        operation.current = null;
        setMessage(describe(outcome));
      } catch (cause) {
        if (cause instanceof ApiError && cause.definitive) operation.current = null;
        throw cause;
      }
      setCustomer(await api.send<StaffCustomerView>("POST", "staff/lookup", { by: "phone", phone: target.phone }));
    });

  if (!customer) {
    return <CustomerSearch pending={pending} error={error} onSearch={(query) => void search(query)} />;
  }

  const reset = () => {
    clearError();
    show(null);
  };

  return (
    <section className="panel stack" aria-labelledby="customer-name">
      <div className="row between">
        <div>
          <h1 id="customer-name">{customer.name}</h1>
          <p className="muted">{customer.phone}</p>
        </div>
        <p className="balance">
          <strong>{customer.balance}</strong>/{customer.requiredStamps}
        </p>
      </div>
      <p className="muted">
        {customer.lastStampAt ? `Último sello: ${formatMoment(customer.lastStampAt, timeZone)}` : "Aún no tiene visitas"}
        {customer.awaitingFirstStampReferral && " · Viene recomendado"}
      </p>
      {message && (
        <p className="notice good" role="status">
          {message}
        </p>
      )}
      <FormError error={error} />
      <button
        className="primary big"
        disabled={pending}
        onClick={() => void perform<StampOutcome>("staff/stamps", customer, stampMessage)}
      >
        Marcar sello
      </button>
      <button
        className="big"
        disabled={pending || !customer.canRedeem}
        onClick={() => {
          if (!window.confirm(`¿Entregar "${customer.rewardLabel}" a ${customer.name}?`)) return;
          void perform<RedeemOutcome>(
            "staff/redemptions",
            customer,
            ({ rewardLabel, balance }) => `Premio entregado: ${rewardLabel}. Le quedan ${balance}.`,
          );
        }}
      >
        {customer.canRedeem ? `Canjear: ${customer.rewardLabel}` : `Canje a los ${customer.requiredStamps} sellos`}
      </button>
      {recovery ? (
        <div className="center">
          <QrImage svg={recovery.qrSvg} label="QR para abrir la tarjeta en otro dispositivo" />
          <p>El cliente debe escanearlo con su móvil. Caduca: {formatMoment(recovery.expiresAt, timeZone)}.</p>
        </div>
      ) : (
        <button
          className="link"
          disabled={pending}
          onClick={() =>
            void run(async () =>
              setRecovery(await api.send<Recovery>("POST", "staff/recovery-links", { customerId: customer.id })),
            )
          }
        >
          Abrir su tarjeta en otro móvil
        </button>
      )}
      <button onClick={reset} disabled={pending}>
        Siguiente cliente
      </button>
    </section>
  );
};
