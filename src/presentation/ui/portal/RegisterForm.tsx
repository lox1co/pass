"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { ApiClient } from "../shared/api";
import { Field, FormError } from "../shared/fields";
import { useAction } from "../shared/useAction";

export const RegisterForm = ({ slug, referralCode }: { slug: string; referralCode: string }) => {
  const router = useRouter();
  const { pending, error, run } = useAction();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    void run(async () => {
      await new ApiClient(slug).send("POST", "customers", {
        name: text("name"),
        phone: text("phone"),
        referralCode: text("referralCode") || null,
        privacyAccepted: data.get("privacy") === "on",
      });
      router.replace(`/t/${slug}/card`);
    });
  };

  return (
    <form className="stack" onSubmit={submit}>
      <Field label="Nombre" name="name" autoComplete="name" required minLength={2} maxLength={80} error={error} />
      <Field label="Teléfono" name="phone" type="tel" autoComplete="tel" required maxLength={40} error={error} />
      <Field
        label="Código de invitación (opcional)"
        name="referralCode"
        defaultValue={referralCode}
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={20}
        error={error}
      />
      <label className="check">
        <input type="checkbox" name="privacy" required />
        <span>
          Acepto el{" "}
          <a href={`/t/${slug}/privacy`} target="_blank" rel="noreferrer">
            aviso de privacidad
          </a>
        </span>
      </label>
      <FormError error={error} fields={["name", "phone", "referralCode"]} />
      <button className="primary" disabled={pending}>
        {pending ? "Creando tarjeta…" : "Crear mi tarjeta"}
      </button>
    </form>
  );
};
