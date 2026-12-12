import type { Metadata } from "next";
import { JetBrains_Mono, Urbanist } from "next/font/google";
import { cn } from "cn";

import { AppProviders } from "@/components/layout/providers";
import "./globals.css";

const urbanist = Urbanist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Project Sachet — Aviation & Railway Safety Co-Pilot",
  description:
    "4-stage telemetry compaction, 30-day rolling Episodic Memory, deterministic Python physics sandbox, and audited Human Safety Gate.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans", urbanist.variable, jetbrainsMono.variable)}
    >
      <body className="min-h-screen antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
