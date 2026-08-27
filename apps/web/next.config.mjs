/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@agencyflow/shared'],
  async rewrites() {
    return [];
  },
};

export default nextConfig;
