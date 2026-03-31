"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { motion } from "framer-motion";

type Tab = {
  href: string;
  label: string;
  icon: ReactNode;
};

const tabs: Tab[] = [
  {
    href: "/go",
    label: "出发",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12Z" />
      </svg>
    ),
  },
  {
    href: "/map",
    label: "地图",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m3 7 6-3 6 3 6-3v13l-6 3-6-3-6 3V7Z" />
        <path d="M9 4v13" />
        <path d="M15 7v13" />
      </svg>
    ),
  },
  {
    href: "/profile",
    label: "我的",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="5" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </svg>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  if (pathname?.startsWith("/detail/")) return null;

  return (
    <nav className="tab-bar">
      <div className="mx-auto flex max-w-md items-center justify-around py-2">
        {tabs.map((tab) => {
          const active =
            pathname === tab.href || pathname?.startsWith(`${tab.href}/`);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={[
                "relative flex flex-col items-center gap-0.5 px-6 py-1 transition-colors",
                active
                  ? "text-primary neon-text-cyan"
                  : "text-muted-foreground hover:text-foreground/80",
              ].join(" ")}
              aria-current={active ? "page" : undefined}
            >
              {active ? (
                <motion.div
                  layoutId="tab-indicator"
                  className="absolute -top-2 h-0.5 w-8 rounded-full bg-primary neon-glow-cyan"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              ) : null}
              {tab.icon}
              <span className="text-[10px] font-medium">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
