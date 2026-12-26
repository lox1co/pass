"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { SETTING_LIMITS, type TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { ApiClient } from "../shared/api";
import { Field, FormError } from "../shared/fields";
import { useAction } from "../shared/useAction";

type NumericName = keyof typeof SETTING_LIMITS;

const REWARDS = [
  { type: "free_item", label: "Producto gratis", value: "Producto de regalo" },
  { type: "percentage_discount", label: "Descuento", value: "Porcentaje de descuento (1 a 100)" },
];

const FIELD_NAMES = [
  "name",
  "primaryColor",
  "logoUrl",
  "countryCode",
  "timeZone",
  "privacyContact",
  "rewardValue",
  ...Object.keys(SETTING_LIMITS),
];

export const SettingsForm = ({ slug, initial }: { slug: string; initial: TenantSettingsProps }) => {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [rewardType, setRewardType] = useState(initial.rewardType);
  const [saved, setSaved] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: keyof TenantSettingsProps) => String(data.get(name) ?? "").trim();
    const numbers = Object.fromEntries(
      Object.keys(SETTING_LIMITS).map((name) => [name, Number(data.get(name))]),
    ) as Record<NumericName, number>;
    setSaved(false);
    void run(async () => {
      await new ApiClient(slug).send("PUT", "admin/settings", {
        ...numbers,
        name: text("name"),
        primaryColor: text("primaryColor"),
        logoUrl: text("logoUrl") || null,
        countryCode: text("countryCode").toUpperCase(),
        timeZone: text("timeZone"),
        privacyContact: text("privacyContact"),
        rewardType,
        rewardValue: text("rewardValue"),
      } satisfies TenantSettingsProps);
      setSaved(true);
      router.refresh();
    });
  };

  const number = (name: NumericName, label: string, hint?: string) => {
    const [min, max] = SETTING_LIMITS[name];
    return (
      <Field
        label={label}
        name={name}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        required
        defaultValue={initial[name]}
        hint={hint ?? `De ${min} a ${max}`}
        error={error}
      />
    );
  };

  return (
    <form className="panel stack loose" onSubmit={submit}>
      <h1>Ajustes</h1>
      <fieldset>
        <legend>Marca</legend>
        <Field label="Nombre" name="name" required defaultValue={initial.name} maxLength={80} error={error} />
        <Field label="Color" name="primaryColor" type="color" defaultValue={initial.primaryColor} error={error} />
        <Field
          label="Enlace del logo"
          name="logoUrl"
          type="url"
          defaultValue={initial.logoUrl ?? ""}
          hint="Debe empezar por https. Vacío: se muestran las iniciales"
          error={error}
        />
      </fieldset>
      <fieldset>
        <legend>Sellos y premio</legend>
        {number("requiredStamps", "Sellos para el premio")}
        {number("stampCooldownMinutes", "Minutos entre sellos del mismo cliente", "0 desactiva la espera")}
        <div className="field">
          <label htmlFor="reward-type">Tipo de premio</label>
          <select id="reward-type" value={rewardType} onChange={(event) => setRewardType(event.target.value)}>
            {REWARDS.map((reward) => (
              <option key={reward.type} value={reward.type}>
                {reward.label}
              </option>
            ))}
          </select>
        </div>
        <Field
          key={rewardType}
          label={REWARDS.find((reward) => reward.type === rewardType)?.value ?? "Premio"}
          name="rewardValue"
          required
          maxLength={80}
          defaultValue={rewardType === initial.rewardType ? initial.rewardValue : ""}
          error={error}
        />
      </fieldset>
      <fieldset>
        <legend>Referidos</legend>
        {number("referralBonusStamps", "Sellos por cada invitado")}
        {number("monthlyReferralStampCap", "Tope de sellos de bono al mes")}
      </fieldset>
      <fieldset>
        <legend>Cliente fijo</legend>
        {number("regularMinVisits", "Visitas mínimas")}
        {number("regularWindowDays", "En los últimos días")}
      </fieldset>
      <fieldset>
        <legend>Duraciones</legend>
        {number("customerSessionDays", "Sesión del cliente, en días sin uso")}
        {number("staffSessionHours", "Sesión del equipo, en horas")}
        {number("recoveryLinkMinutes", "QR de recuperación, en minutos")}
      </fieldset>
      <fieldset>
        <legend>País y privacidad</legend>
        <Field label="País" name="countryCode" required maxLength={2} defaultValue={initial.countryCode} hint="Dos letras, por ejemplo PE" error={error} />
        <Field label="Zona horaria" name="timeZone" required defaultValue={initial.timeZone} hint="Por ejemplo America/Lima" error={error} />
        <Field label="Contacto de privacidad" name="privacyContact" required defaultValue={initial.privacyContact} hint="Aparece en el aviso público" error={error} />
      </fieldset>
      <FormError error={error} fields={FIELD_NAMES} />
      {error?.field && (
        <p className="notice bad" role="alert">
          Revisa el campo marcado.
        </p>
      )}
      {saved && (
        <p className="notice good" role="status">
          Ajustes guardados.
        </p>
      )}
      <button className="primary" disabled={pending}>
        {pending ? "Guardando…" : "Guardar ajustes"}
      </button>
    </form>
  );
};
