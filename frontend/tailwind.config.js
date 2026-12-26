/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        base: { DEFAULT: 'rgb(var(--base) / <alpha-value>)', deep: 'rgb(var(--base-deep) / <alpha-value>)', elevated: 'rgb(var(--base-elevated) / <alpha-value>)', raised: 'rgb(var(--base-raised) / <alpha-value>)' },
        border: { DEFAULT: 'rgb(var(--border) / <alpha-value>)', subtle: 'rgb(var(--border-subtle) / <alpha-value>)', strong: 'rgb(var(--border-strong) / <alpha-value>)' },
        ink: { DEFAULT: 'rgb(var(--ink) / <alpha-value>)', secondary: 'rgb(var(--ink-secondary) / <alpha-value>)', tertiary: 'rgb(var(--ink-tertiary) / <alpha-value>)', faint: 'rgb(var(--ink-faint) / <alpha-value>)' },
        accent: { 50:'rgb(var(--accent-50) / <alpha-value>)',100:'rgb(var(--accent-100) / <alpha-value>)',200:'rgb(var(--accent-200) / <alpha-value>)',300:'#a5b4fc',400:'#818cf8',500:'#6366f1',600:'#4f46e5',700:'#4338ca',800:'#3730a3',900:'#312e81' },
        success: { DEFAULT: 'rgb(var(--success) / <alpha-value>)', bg: 'rgb(var(--success-bg) / <alpha-value>)', border: 'rgb(var(--success-border) / <alpha-value>)' },
        danger: { DEFAULT: 'rgb(var(--danger) / <alpha-value>)', bg: 'rgb(var(--danger-bg) / <alpha-value>)', border: 'rgb(var(--danger-border) / <alpha-value>)' },
        info: { DEFAULT: 'rgb(var(--success) / <alpha-value>)', bg: 'rgb(var(--success-bg) / <alpha-value>)', border: 'rgb(var(--success-border) / <alpha-value>)' },
        warn: { DEFAULT: 'rgb(var(--warn) / <alpha-value>)', bg: 'rgb(var(--warn-bg) / <alpha-value>)', border: 'rgb(var(--warn-border) / <alpha-value>)' },
        violet: { DEFAULT: 'rgb(var(--success) / <alpha-value>)', bg: 'rgb(var(--success-bg) / <alpha-value>)', border: 'rgb(var(--success-border) / <alpha-value>)' },
      },
      borderRadius: {
        card: '1.25rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15,23,42,0.04), 0 16px 40px -24px rgba(15,23,42,0.28)',
        glow: '0 12px 32px -12px rgba(79,70,229,0.45)',
        'glow-lg': '0 28px 70px -28px rgba(79,70,229,0.45)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-700px 0' },
          '100%': { backgroundPosition: '700px 0' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: 1, transform: 'scale(1)' },
          '50%': { opacity: 0.5, transform: 'scale(0.85)' },
        },
        'fade-up': {
          '0%': { opacity: 0, transform: 'translateY(8px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        'ring-fill': {
          '0%': { strokeDashoffset: 'var(--ring-circumference)' },
          '100%': { strokeDashoffset: 'var(--ring-offset)' },
        },
        blob: {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '33%': { transform: 'translate(30px, -40px) scale(1.1)' },
          '66%': { transform: 'translate(-25px, 20px) scale(0.95)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite linear',
        'pulse-dot': 'pulse-dot 1.6s ease-in-out infinite',
        'fade-up': 'fade-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) both',
        'ring-fill': 'ring-fill 1s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        blob: 'blob 14s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
