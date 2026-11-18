/** @type {import('next').NextConfig} */
const config = {
  webpack(webpackConfig) {
    webpackConfig.module.rules.push({ test: /\.html$/i, type: 'asset/source' });
    return webpackConfig;
  },
};

export default config;
