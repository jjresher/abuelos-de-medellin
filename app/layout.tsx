import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";

import "./globals.css";

const titulares = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz", "wdth"], variable: "--f-titulares", display: "swap" });
const texto = Instrument_Sans({ subsets: ["latin"], variable: "--f-texto", display: "swap" });

export const metadata: Metadata = {
  title: "Medellín 2040",
  description: "Mapa de las 21 comunas y corregimientos de Medellín: cómo envejece la ciudad entre 2000 y 2050.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#eceef2",
};

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${titulares.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
