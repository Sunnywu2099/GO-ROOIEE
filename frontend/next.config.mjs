/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Production hardening: no framework banner, gzip/brotli on, no client source maps.
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,

  // 浏览器统一请求本站 /api/v1/*，由 Next 服务端转发到 FastAPI，避免跨域与 token 暴露。
  // 后端未启动时页面仍可用（各页保留本地内容层降级，见 lib/content.ts）。
  async rewrites() {
    const onVercel = process.env.VERCEL === '1';

    // 容错清洗：Vercel 环境变量常被误粘贴成带引号（"https://x"）、带反引号、
    // 带尾斜杠或首尾空格的值。这些都会让 rewrite.destination 的开头不再是
    // http(s)://，触发 Vercel 的 "Invalid rewrite found" 并使构建退出 1。
    const raw = (process.env.NEXT_PUBLIC_API_BASE_URL || '').trim();
    const cleaned = raw
      .replace(/^["'`\s]+|["'`\s]+$/g, '') // 去掉包裹的引号 / 反引号 / 空白
      .replace(/\/+$/, ''); // 去掉尾部斜杠

    // 用 URL 解析器规范化，只保留 scheme + host + port（origin），自动丢弃
    // 路径、查询串、userinfo 等；解析失败（空值 / 缺协议 / 含空格）则为 null。
    let apiBase = null;
    try {
      const u = new URL(cleaned);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        apiBase = u.origin;
      }
    } catch {
      apiBase = null;
    }

    // 本地开发未配置时回退到 localhost:8000；Vercel 上绝不回退到 localhost。
    if (!apiBase && !onVercel) {
      apiBase = 'http://localhost:8000';
    }

    // 最后一道保险：任何情况下都必须以 http(s):// 开头，否则不生成 rewrite，
    // 让构建通过（页面走 lib/content.ts 本地内容层，需后端的功能暂不可用）。
    if (!apiBase || !/^https?:\/\/[^\s]+$/.test(apiBase)) {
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
