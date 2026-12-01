/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 浏览器统一请求本站 /api/v1/*，由 Next 服务端转发到后端，避免跨域与 token 暴露。
  // 后端未启动时页面仍可用（页面走本地 mock，见各 page 的 TODO 注释）。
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
};

export default nextConfig;
