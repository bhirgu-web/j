import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "कर्म फल ज्योतिष | Karma Phal Jyotish",
  description: "विश्वसनीय ज्योतिष परामर्श, पूजा सेवाएँ और सनातन धर्म से जुड़ी सुविधाएँ।",
};

async function getActiveTheme(): Promise<"traditional" | "modern" | "hybrid"> {
  const base = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) return "hybrid";
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/website/theme`, { cache: "no-store" });
    if (!response.ok) return "hybrid";
    const data = await response.json();
    return ["traditional", "modern", "hybrid"].includes(data.themeCode) ? data.themeCode : "hybrid";
  } catch { return "hybrid"; }
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = await getActiveTheme();
  return (
    <html lang="hi" data-theme={theme}>
      <body>{children}</body>
    </html>
  );
}
