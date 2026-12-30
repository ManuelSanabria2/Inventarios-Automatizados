import { connection } from "next/server";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { PwaRegistration } from "@/components/ui/pwa-registration";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// El eje de ancho permite condensar los títulos sin cargar otra fuente.
const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  axes: ["wdth"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Gestión de inventarios",
  description:
    "Sistema de control de inventarios, bodegas por técnico y lectura asistida de hojas de consumo.",
  icons: [
    { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
  ],
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1f2224",
  colorScheme: "dark",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Los scripts de Next necesitan el nonce de esta petición, también en las páginas de acceso.
  await connection();
  return (
    <html
      lang="es"
      className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-180.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
      </head>
      <body className="min-h-full flex flex-col text-foreground">
        <PwaRegistration />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
