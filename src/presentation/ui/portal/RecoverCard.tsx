"use client";

import { useRouter } from "next/navigation";
import { ApiClient } from "../shared/api";
import { FormError } from "../shared/fields";
import { useAction } from "../shared/useAction";

export const RecoverCard = ({ slug, token }: { slug: string; token: string }) => {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const open = () =>
    run(async () => {
      await new ApiClient(slug).send("POST", "recover", { token });
      router.replace(`/t/${slug}/card`);
    });
  return (
    <section className="panel stack">
      <h1>Abre tu tarjeta aquí</h1>
      <p>Tu tarjeta quedará en este dispositivo y se cerrará en el anterior.</p>
      <FormError error={error} />
      <button className="primary" onClick={() => void open()} disabled={pending}>
        {pending ? "Abriendo…" : "Abrir mi tarjeta"}
      </button>
    </section>
  );
};
