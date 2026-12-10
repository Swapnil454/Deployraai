import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      }
    ],
  },
  async rewrites() {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    return [
      {
        source: '/api/uptime-proxy/:path*',
        destination: `${apiBase}/api/:path*`,
      },
      {
        source: '/api/uptime-cron/external/:path*',
        destination: `${apiBase}/api/uptime-cron/external/:path*`,
      },
    ];
  },
};

export default nextConfig;
