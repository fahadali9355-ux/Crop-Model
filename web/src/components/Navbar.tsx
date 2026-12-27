"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { SproutIcon } from "@/components/Icons";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/ml", label: "ML Prediction" },
  { href: "/rules", label: "Rule-Based Analysis" },
] as const;

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#D8CEB8] bg-[#FFFDF8]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#123C2D] hover:opacity-90 transition-opacity"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#123C2D] text-[#FAF6EE]">
            <SproutIcon className="w-5 h-5" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight">
            Crop &amp; Land Analyzer
          </span>
        </Link>

        <nav aria-label="Main navigation" className="flex items-center gap-1.5 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-[#123C2D] text-[#FAF6EE]"
                    : "text-[#43574D] hover:bg-[#F2EAD9] hover:text-[#123C2D]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
