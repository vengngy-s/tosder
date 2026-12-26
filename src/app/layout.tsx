import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { isConfigured } from "@/server/env";
import "./globals.css";

const figtree = localFont({ src: "./fonts/figtree.woff2", variable: "--font-figtree", weight: "300 900" });
const bricolage = localFont({ src: "./fonts/bricolage.woff2", variable: "--font-bricolage", weight: "200 800" });

export const metadata: Metadata = {
  title: { default: "Tosder: plan trips together", template: "%s | Tosder" },
  description: "Plan your own trips, organise them with friends and family, and share the journey.",
  applicationName: "Tosder",
};

export const viewport: Viewport = { themeColor: "#0f5a4c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${bricolage.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {isConfigured("clerk") ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            signInFallbackRedirectUrl="/dashboard"
            signUpFallbackRedirectUrl="/dashboard"
            appearance={{ variables: { colorPrimary: "#0f5a4c", borderRadius: "0.625rem" } }}
          >
            {children}
          </ClerkProvider>
        ) : children}
      </body>
    </html>
  );
}
