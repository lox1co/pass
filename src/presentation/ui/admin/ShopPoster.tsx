"use client";

import { QrImage } from "../shared/fields";

export const ShopPoster = ({ shopName, url, qrSvg }: { shopName: string; url: string; qrSvg: string }) => (
  <section className="panel center stack">
    <div className="poster">
      <h1>{shopName}</h1>
      <p>Escanea y crea tu tarjeta de sellos</p>
      <QrImage svg={qrSvg} label="QR de registro del local" />
      <p className="muted">{url}</p>
    </div>
    <button className="primary no-print" onClick={() => window.print()}>
      Imprimir cartel
    </button>
  </section>
);
