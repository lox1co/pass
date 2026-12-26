import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tarjeta de sellos", template: "%s · Tarjeta de sellos" },
  description: "Tu tarjeta de sellos digital.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f1f4f2" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
