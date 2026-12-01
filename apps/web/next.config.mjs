/** @type {import('next').NextConfig} */
const config = {
  experimental: { globalNotFound: true },
  async redirects() {
    return [{
      source: '/:path*',
      has: [{ type: 'host', value: 'www.opendamoa.com' }],
      destination: 'https://opendamoa.com/:path*',
      permanent: true,
    }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
      ...(process.env.NODE_ENV === 'production'
        ? [{
            source: '/:path*',
            has: [{ type: 'header', key: 'x-forwarded-proto', value: 'https' }],
            headers: [{ key: 'Strict-Transport-Security', value: 'max-age=86400' }],
          }]
        : []),
    ];
  },
  webpack(webpackConfig) {
    webpackConfig.module.rules.push({ test: /\.html$/i, type: 'asset/source' });
    return webpackConfig;
  },
};

export default config;
