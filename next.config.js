/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: { unoptimized: true },
  webpack: (config) => {
    config.externals = [...(config.externals || []), { 'pdf-parse': 'commonjs pdf-parse' }];
    return config;
  },
};

module.exports = nextConfig;
