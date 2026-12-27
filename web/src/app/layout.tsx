import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import React from "react";
import { MotionProvider } from "@/components/MotionProvider";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fraunces",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Crop & Land Analyzer | Precision Land Suitability",
  description:
    "Evaluate land potential and discover ranked crop, fruit, and fodder recommendations using live Open-Meteo weather and deterministic scoring.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-[#FAF6EE] text-[#13221B] selection:bg-[#FEF3C7] selection:text-[#123C2D]">
        <MotionProvider>
          <Navbar />
          {children}
        </MotionProvider>
      </body>
    </html>
  );
}
