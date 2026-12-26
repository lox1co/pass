"use client";

import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import type { ApiError } from "./api";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly name: string;
  readonly hint?: ReactNode;
  readonly error?: ApiError | null;
}

export const Field = ({ label, hint, error, ...input }: FieldProps) => {
  const id = useId();
  const invalid = error?.field === input.name;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={invalid} aria-describedby={hint || invalid ? `${id}-help` : undefined} {...input} />
      {(hint || invalid) && (
        <small id={`${id}-help`} className={invalid ? "error-text" : undefined}>
          {invalid ? error.message : hint}
        </small>
      )}
    </div>
  );
};

export const FormError = ({ error, fields = [] }: { error: ApiError | null; fields?: readonly string[] }) =>
  error && !(error.field && fields.includes(error.field)) ? (
    <p className="notice bad" role="alert">
      {error.message}
    </p>
  ) : null;

export const QrImage = ({ svg, label }: { svg: string; label: string }) => (
  <div className="qr" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />
);
