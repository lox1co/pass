"use client";

import { type FormEvent, useState } from "react";
import type { CustomerQuery } from "@/application/loyalty/FindCustomer";
import type { ApiError } from "../shared/api";
import { Field, FormError } from "../shared/fields";
import { QrScanner } from "./QrScanner";

interface Props {
  readonly pending: boolean;
  readonly error: ApiError | null;
  readonly onSearch: (query: CustomerQuery) => void;
}

export const CustomerSearch = ({ pending, error, onSearch }: Props) => {
  const [scanning, setScanning] = useState(false);

  const read = (payload: string) => {
    setScanning(false);
    onSearch({ by: "qr", payload });
  };

  const submit = (event: FormEvent<HTMLFormElement>, by: CustomerQuery["by"]) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get(by) ?? "");
    onSearch(by === "qr" ? { by, payload: value } : { by, phone: value });
  };

  return (
    <section className="panel stack">
      <h1>¿A quién le marcamos?</h1>
      {scanning ? (
        <QrScanner onRead={read} onCancel={() => setScanning(false)} />
      ) : (
        <button className="primary big" onClick={() => setScanning(true)} disabled={pending}>
          Escanear QR
        </button>
      )}
      <form className="inline-form" onSubmit={(event) => submit(event, "phone")}>
        <Field label="Teléfono del cliente" name="phone" type="tel" autoComplete="off" required maxLength={40} />
        <button disabled={pending}>Buscar</button>
      </form>
      <FormError error={error} />
      <details>
        <summary>Escribir el contenido del QR</summary>
        <form className="inline-form" onSubmit={(event) => submit(event, "qr")}>
          <Field label="Contenido del QR" name="qr" autoComplete="off" required maxLength={200} />
          <button disabled={pending}>Buscar</button>
        </form>
      </details>
    </section>
  );
};
