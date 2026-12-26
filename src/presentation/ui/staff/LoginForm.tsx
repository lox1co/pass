"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { ApiClient } from "../shared/api";
import { Field, FormError } from "../shared/fields";
import { useAction } from "../shared/useAction";

export const LoginForm = ({ slug }: { slug: string }) => {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      const { role } = await new ApiClient(slug).send<{ role: "OWNER" | "STAFF" }>("POST", "session", {
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      router.replace(`/t/${slug}/${role === "OWNER" ? "admin" : "staff"}`);
    });
  };
  return (
    <form className="panel stack" onSubmit={submit}>
      <h1>Acceso del equipo</h1>
      <Field label="Email" name="email" type="email" autoComplete="username" required />
      <Field label="Contraseña" name="password" type="password" autoComplete="current-password" required />
      <FormError error={error} />
      <button className="primary" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
};
