import type { NextConfig } from "next";
import nextPwa from "next-pwa";

const nextConfig: NextConfig = {
  turbopack: {},
};

const withPWA = nextPwa({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
});

export default withPWA(nextConfig);
