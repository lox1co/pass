"use client";

import { useEffect, useState } from "react";
import type { CustomerCardView } from "@/application/customer/GetCustomerCard";
import { ApiClient, ApiError } from "../shared/api";
import { QrImage } from "../shared/fields";
import { EVENT_LABELS, formatMoment, plural, signed } from "../shared/format";
import { StampGrid } from "./StampGrid";

interface Props {
  readonly slug: string;
  readonly shopName: string;
  readonly timeZone: string;
  readonly inviteBaseUrl: string;
  readonly initial: CustomerCardView;
}

const REFRESH_MS = 10_000;

const useLiveCard = (slug: string, initial: CustomerCardView): CustomerCardView => {
  const [card, setCard] = useState(initial);
  useEffect(() => {
    const client = new ApiClient(slug);
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        setCard(await client.get<CustomerCardView>("card"));
      } catch (error) {
        if (error instanceof ApiError && error.code === "NOT_AUTHENTICATED") window.location.assign(`/t/${slug}`);
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const onVisible = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [slug]);
  return card;
};

const progressText = (card: CustomerCardView): string => {
  if (!card.canRedeem) return `Te faltan ${card.requiredStamps - card.balance} para tu premio`;
  const extra = card.balance - card.requiredStamps;
  return extra > 0 ? `Premio listo. Guardas ${plural(extra, "sello", "sellos")} más` : "Premio listo. Pídelo en caja";
};

export const CustomerCard = ({ slug, shopName, timeZone, inviteBaseUrl, initial }: Props) => {
  const card = useLiveCard(slug, initial);
  const [shareStatus, setShareStatus] = useState("");
  const { referral } = card;
  const inviteUrl = `${inviteBaseUrl}?ref=${referral.code}`;

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: shopName, text: `Te invito a la tarjeta de sellos de ${shopName}`, url: inviteUrl });
        return;
      }
      await navigator.clipboard.writeText(inviteUrl);
      setShareStatus("Enlace copiado");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareStatus(`Comparte este enlace: ${inviteUrl}`);
    }
  };

  return (
    <div className="stack loose">
      <section className="loyalty-card" aria-labelledby="card-title">
        <div className="card-top">
          <h1 id="card-title">{card.name}</h1>
          <p className="balance">
            <strong>{card.balance}</strong>/{card.requiredStamps}
          </p>
        </div>
        <StampGrid balance={card.balance} required={card.requiredStamps} />
        <div className="card-bottom" aria-live="polite">
          <strong>{card.rewardLabel}</strong>
          <span>{progressText(card)}</span>
        </div>
      </section>

      <section className="panel center">
        <h2>Muestra este QR en caja</h2>
        <QrImage svg={card.qrSvg} label="Código QR de tu tarjeta" />
        <p className="muted">También puedes dictar tu teléfono.</p>
      </section>

      {referral.bonusStamps > 0 && referral.monthlyCap > 0 && (
        <section className="panel stack">
          <div>
            <h2>Invita y gana {plural(referral.bonusStamps, "sello", "sellos")}</h2>
            <p className="muted">Los recibes cuando tu invitado hace su primera compra.</p>
          </div>
          <p className="invite-code" aria-label={`Tu código es ${referral.code}`}>
            {referral.code}
          </p>
          <button className="primary" onClick={() => void share()}>
            Compartir invitación
          </button>
          <p role="status" className="muted share-status">
            {shareStatus}
          </p>
          <div>
            <div className="row between">
              <span>Bonos de este mes</span>
              <strong>
                {referral.grantedThisMonth} de {referral.monthlyCap}
              </strong>
            </div>
            <progress max={referral.monthlyCap} value={Math.min(referral.grantedThisMonth, referral.monthlyCap)} />
            <p className="muted">
              {plural(referral.qualified, "invitado con compra", "invitados con compra")} · {referral.pending} por comprar
            </p>
          </div>
        </section>
      )}

      {card.activity.length > 0 && (
        <section className="panel">
          <h2>Últimos movimientos</h2>
          <ul className="activity">
            {card.activity.map((entry) => (
              <li key={entry.id}>
                <span>
                  {EVENT_LABELS[entry.type]}
                  <small>{formatMoment(entry.occurredAt, timeZone)}</small>
                </span>
                <strong>{signed(entry.delta)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
