"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="message">
      <h1>No pudimos cargar la página</h1>
      <p>Revisa tu conexión y vuelve a intentarlo.</p>
      <button className="primary" onClick={reset}>
        Reintentar
      </button>
    </main>
  );
}
