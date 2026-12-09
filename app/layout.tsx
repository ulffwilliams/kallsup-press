import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kallsup – Press",
  description: "Recensioner, intervjuer och omnämnanden av Kallsup.",
  metadataBase: new URL("https://press.kallsup.se"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv">
      <body>{children}</body>
    </html>
  );
}
