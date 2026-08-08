import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cell VFX Studio",
  description:
    "Reinterpret video clips with a cell / text-tile treatment. Mobile-first, 9:16, one-tap export.",
  applicationName: "Cell VFX Studio",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Cell VFX" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#08080a",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
