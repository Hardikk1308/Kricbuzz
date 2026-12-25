import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#080D18',
        surface: '#101827',
        card: '#151F30',
        accent: '#A3F75F',
        danger: '#F87171',
        muted: '#94A3B8',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-space)', 'var(--font-inter)', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(163, 247, 95, 0.25)',
      },
    },
  },
  plugins: [],
};

export default config;
