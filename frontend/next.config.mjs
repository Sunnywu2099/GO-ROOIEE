/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Production hardening: no framework banner, gzip/brotli on, no client source maps.
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,

  // 浏览器统一请求本站 /api/v1/*，由 Next 服务端转发到本机 FastAPI，避免跨域与 token 暴露。
  // 后端未启动时页面仍可用（各页保留本地内容层降级，见 lib/content.ts）。
  async rewrites() {
    const apiBase =
      process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ||
      'http://localhost:8000';
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiBase}/api/v1/:path*`,
      },
    ];
  },

  // 构建产物带内容哈希，可长期缓存；内容页为静态 HTML，首屏无额外数据请求。
  async headers() {
    return [
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
};

export default nextConfig;
