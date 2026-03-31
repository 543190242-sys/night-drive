import type { Metadata } from "next";
import { Noto_Sans_SC, Orbitron } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { FontScaleProvider } from "@/components/FontScaleProvider";

const orbitron = Orbitron({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-orbitron",
  display: "swap",
});

const notoSansSC = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-noto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "夜游指南",
  description: "AI 驱动的夜间出行推荐工具（PWA）",
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#0a0e1a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${orbitron.variable} ${notoSansSC.variable}`}
    >
      <body className="min-h-dvh font-sans">
        <FontScaleProvider>
          <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
            <main className="page-container flex-1 px-4 pb-28 pt-4">{children}</main>
            <BottomNav />
          </div>
        </FontScaleProvider>
      </body>
    </html>
  );
}
