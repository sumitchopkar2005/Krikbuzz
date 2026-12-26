import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
      screens: { '2xl': '1280px' },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        live: 'hsl(var(--live))',
        surface: {
          DEFAULT: 'hsl(var(--surface-2))',
        },
        navy: {
          950: '#060C17',
          900: '#0A1526',
          800: '#0E1F36',
          700: '#132B49',
          600: '#1B3A60',
        },
        pitch: {
          50: '#EEF8F2',
          100: '#D7EEDF',
          200: '#B0DCC3',
          300: '#7FC3A0',
          400: '#4CA57C',
          500: '#24895F',
          600: '#18734E',
          700: '#135C40',
          800: '#0F4631',
          900: '#0B3526',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        card: '0 1px 2px hsl(218 40% 10% / 0.05), 0 8px 24px -12px hsl(218 40% 10% / 0.12)',
        lift: '0 12px 32px -12px hsl(218 45% 8% / 0.28)',
      },
      keyframes: {
        'kb-pulse': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(0.86)' },
        },
        'kb-pop': {
          '0%': { transform: 'scale(0.6)', opacity: '0' },
          '65%': { transform: 'scale(1.08)', opacity: '1' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        'kb-flash': {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.94)' },
          '12%': { opacity: '1', transform: 'translateY(0) scale(1)' },
          '78%': { opacity: '1' },
          '100%': { opacity: '0', transform: 'translateY(-4px)' },
        },
        'kb-rise': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'kb-shimmer': {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        'kb-pulse': 'kb-pulse 1.6s ease-in-out infinite',
        'kb-pop': 'kb-pop 320ms ease-out',
        'kb-flash': 'kb-flash 2.6s ease forwards',
        'kb-rise': 'kb-rise 240ms ease-out',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
