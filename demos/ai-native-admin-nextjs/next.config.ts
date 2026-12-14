import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['node:sqlite', 'mammoth', 'xlsx', 'unpdf'],
  webpack: (config, { isServer }) => {
    if (isServer) {
      const externals = Array.isArray(config.externals) ? config.externals : [];
      config.externals = [...externals, 'node:sqlite', 'mammoth', 'xlsx', 'unpdf'];
    }
    return config;
  },
};

export default nextConfig;
