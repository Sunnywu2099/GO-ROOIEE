import type { Config } from 'tailwindcss';

// 视觉令牌不在此处写死色值，全部引用 globals.css 的 CSS 变量。
// 三套主题只切换 data-theme，不改任何 Tailwind 类名（对齐 02 §3.5）。
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      // 使用 RGB 通道变量，使 bg-ink-900/60 等透明度修饰符正常生效；
      // 通道值与 globals.css 的 02 §3 hex 令牌一一对应。
      colors: {
        // ROOIEE Brand Brief §06 — flexible multi-color system.
        // Existing brand/ink/surface tokens above stay for the functional pages.
        rx: {
          paper: '#F7F6F0',
          ink: '#191C23',
          lime: '#C9F36B',
          blue: '#7777F7',
          coral: '#FF8A72',
          gold: '#F4C96B',
          orange: '#FF9D42',
          pink: '#F28BBE',
          sky: '#83D5F5',
          lavender: '#B8A3F5',
          mint: '#A8E6C2',
          yellow: '#FFE16B',
          tomato: '#F15B4A',
          lilac: '#E5DDF9',
        },
        brand: {
          50: 'rgb(var(--brand-50-rgb) / <alpha-value>)',
          100: 'rgb(var(--brand-100-rgb) / <alpha-value>)',
          500: 'rgb(var(--brand-500-rgb) / <alpha-value>)',
          600: 'rgb(var(--brand-600-rgb) / <alpha-value>)',
          700: 'rgb(var(--brand-700-rgb) / <alpha-value>)',
        },
        accent: {
          50: 'rgb(var(--accent-50-rgb) / <alpha-value>)',
          500: 'rgb(var(--accent-500-rgb) / <alpha-value>)',
          600: 'rgb(var(--accent-600-rgb) / <alpha-value>)',
        },
        ink: {
          900: 'rgb(var(--ink-900-rgb) / <alpha-value>)',
          600: 'rgb(var(--ink-600-rgb) / <alpha-value>)',
          400: 'rgb(var(--ink-400-rgb) / <alpha-value>)',
        },
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        subtle: 'rgb(var(--surface-subtle-rgb) / <alpha-value>)',
        line: 'rgb(var(--border-rgb) / <alpha-value>)',
        success: 'rgb(var(--success-rgb) / <alpha-value>)',
        warning: 'rgb(var(--warning-rgb) / <alpha-value>)',
        danger: 'rgb(var(--danger-rgb) / <alpha-value>)',
        info: 'rgb(var(--info-rgb) / <alpha-value>)',
        review: 'rgb(var(--review-rgb) / <alpha-value>)',
        primary: 'rgb(var(--brand-500-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
        num: ['var(--font-num)'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        pill: 'var(--radius-pill)',
      },
      boxShadow: {
        card: 'var(--card-shadow)',
        'card-hover': 'var(--card-shadow-hover)',
      },
      backgroundImage: {
        'progress-fill': 'var(--progress-fill)',
        'cta-gradient': 'var(--cta-gradient)',
        'hero-bg': 'var(--hero-bg)',
      },
      screens: {
        sm: '640px',
        md: '768px',
        lg: '1024px',
        xl: '1280px',
      },
      maxWidth: {
        container: 'var(--container-max)',
      },
    },
  },
  plugins: [],
};

export default config;
