import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "कर्म फल ज्योतिष | Karma Phal Jyotish",
  description:
    "विश्वसनीय ज्योतिष परामर्श, पूजा सेवाएँ और सनातन धर्म से जुड़ी सुविधाएँ।",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hi" data-theme="hybrid">
      <body>{children}</body>
    </html>
  );
}
