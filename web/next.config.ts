import type { NextConfig } from "next";

const serverUrl = process.env.STUDIO_SERVER_URL ?? "http://localhost:4000";
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  output: isDev ? undefined : "export",
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isDev && {
    async rewrites() {
      return [
        { source: "/api/:path*", destination: `${serverUrl}/api/:path*` },
        { source: "/socket.io/:path*", destination: `${serverUrl}/socket.io/:path*` },
      ];
    },
  }),
};

export default nextConfig;
