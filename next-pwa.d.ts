declare module "next-pwa" {
  import type { NextConfig } from "next";

  type NextPwaOptions = Record<string, unknown>;
  type NextPwaWrapper = (nextConfig: NextConfig) => NextConfig;

  export default function nextPwa(options: NextPwaOptions): NextPwaWrapper;
}

