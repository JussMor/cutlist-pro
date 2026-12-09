import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    // The legacy workshop editor is gone. Its URLs land on the Studio project list.
    return [
      { source: "/nuevo", destination: "/studio/projects", permanent: false },
      {
        source: "/proyecto/:path*",
        destination: "/studio/projects",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
