import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SessionProvider } from "@/components/session-provider";
import { startScript } from "@/lib/device";
import "./globals.css";

const figtree = localFont({ src: "./fonts/figtree.woff2", variable: "--font-figtree", weight: "300 900" });
const bricolage = localFont({ src: "./fonts/bricolage.woff2", variable: "--font-bricolage", weight: "200 800" });

export const metadata: Metadata = {
  title: { default: "Tosder: plan trips together", template: "%s | Tosder" },
  description: "Plan your own trips, organise them with friends and family, and share the journey.",
  applicationName: "Tosder",
  appleWebApp: { capable: true, title: "Tosder" },
};

export const viewport: Viewport = { themeColor: "#0077ff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${figtree.variable} ${bricolage.variable} h-full antialiased`}>
      <head><script dangerouslySetInnerHTML={{ __html: startScript }} /></head>
      <body className="min-h-full font-sans">
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
