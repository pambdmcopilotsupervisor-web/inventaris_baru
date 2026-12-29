import type { Metadata } from "next";
import { AuthProvider } from "@/contexts/AuthContext";
import "@fontsource/fira-sans/latin-300.css";
import "@fontsource/fira-sans/latin-400.css";
import "@fontsource/fira-sans/latin-500.css";
import "@fontsource/fira-sans/latin-600.css";
import "@fontsource/fira-sans/latin-700.css";
import "@fontsource/fira-code/latin-400.css";
import "@fontsource/fira-code/latin-500.css";
import "@fontsource/fira-code/latin-600.css";
import "@fontsource/fira-code/latin-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "PEDAMI Inventaris",
  description: "Sistem Inventaris Koperasi Konsumen Pedami",
  icons: {
    icon: "/pedami-logo.png",
    shortcut: "/pedami-logo.png",
    apple: "/pedami-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full">
      <body className="min-h-full flex flex-col"><AuthProvider>{children}</AuthProvider></body>
    </html>
  );
}
