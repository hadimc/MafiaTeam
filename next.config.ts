import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname),
  },
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  experimental: {
    // Group icon uploads are capped at 2 MB in application code.
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
