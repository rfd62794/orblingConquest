
import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
    ],
  },
  // allowedDevOrigins should be a top-level key
  allowedDevOrigins: [
    // This is the origin mentioned in your server logs
    'https://9000-firebase-studio-1749356611313.cluster-hf4yr35cmnbd4vhbxvfvc6cp5q.cloudworkstations.dev',
  ],
  experimental: {
    // Remove allowedDevOrigins from here if it was previously,
    // or ensure other experimental flags are correctly placed.
  },
};

export default nextConfig;
