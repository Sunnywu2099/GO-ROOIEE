/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Production hardening: no framework banner, gzip/brotli on, no client source maps.
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,

  // 浏览器统一请求本站 /api/v1/*，由 Next 服务端转发到FastAPI，避免跨域与 token 暴露。
  // 后端未启动时页面仍可用（各页保留本地内容层降级，见 lib/content.ts）。
  async rewrites() {
    const configured = (process.env.NEXT_PUBLIC_API_BASE_URL || '').trim().replace(/\/$/, '');
    const onVercel = process.env.VERCEL === '1';
    const apiBase = configured || 'http://localhost:8000';

    // Vercel 构建会校验每条 rewrite 的 destination：只有指向公网 https 源才合法，
    // localhost / 127 / 缺协议 / 空值 / 带引号等任何异常值都会报 "Invalid rewrite found"
    // 并让构建退出 1。因此 Vercel 上仅当配置是合法公网 https 地址时才生成 rewrite；
    // 其余情况不生成（页面走 lib/content.ts 本地内容层降级，功能需后端）。
    // 本地开发（非 Vercel）保留指向 localhost:8000 的转发，行为不变。
    const isPublicHttps = /^https:\/\/[a-z0-9][a-z0-9.-]*(?::\d+)?$/i.test(apiBase);
    const isLocalHttp = /^http:\/\/(localhost|127(?:\.\d+){3})(?::\d+)?$/i.test(apiBase);
    const allowed = onVercel ? isPublicHttps : (isPublicHttps || isLocalHttp);
    if (!allowed) {
      return [];
    }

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
