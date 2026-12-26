"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import type { StaffView } from "@/application/staff/ManageStaff";
import { ApiClient } from "../shared/api";
import { Field, FormError } from "../shared/fields";
import { useAction } from "../shared/useAction";

export const TeamPanel = ({ slug, team }: { slug: string; team: readonly StaffView[] }) => {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const api = new ApiClient(slug);

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      await api.send("POST", "admin/staff", {
        name: String(data.get("name")),
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      form.reset();
      router.refresh();
    });
  };

  const deactivate = (member: StaffView) => {
    if (!window.confirm(`¿Desactivar a ${member.name}? Perderá el acceso de inmediato.`)) return;
    void run(async () => {
      await api.send("DELETE", `admin/staff/${member.id}`);
      router.refresh();
    });
  };

  return (
    <section className="panel stack loose">
      <h1>Equipo</h1>
      <ul className="activity">
        {team.map((member) => (
          <li key={member.id} className={member.active ? undefined : "voided"}>
            <span>
              <b>{member.name}</b>
              <small>
                {member.email} · {member.role === "OWNER" ? "Dueño" : "Caja"}
                {!member.active && " · Desactivado"}
              </small>
            </span>
            {member.role === "STAFF" && member.active && (
              <button
                className="small"
                disabled={pending}
                onClick={() => deactivate(member)}
                aria-label={`Desactivar a ${member.name}`}
              >
                Desactivar
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className="stack" onSubmit={create}>
        <h2>Añadir cajero</h2>
        <Field label="Nombre" name="name" required minLength={2} maxLength={80} autoComplete="off" error={error} />
        <Field label="Email" name="email" type="email" required autoComplete="off" error={error} />
        <Field label="Contraseña" name="password" type="password" required minLength={10} autoComplete="new-password" hint="Mínimo 10 caracteres" error={error} />
        <FormError error={error} fields={["name", "email", "password"]} />
        <button className="primary" disabled={pending}>
          Añadir cajero
        </button>
      </form>
    </section>
  );
};
