// Design tokens (DESIGN.md, which replaces the colours and fonts of spec 13.1, see D75).
// Components use these names (bg-brand, text-muted, ...) and never raw hex values; the fruit
// colours live in src/components/catalog/tones.js.
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#1B5E3B', dark: '#123F28', soft: '#E4EFE7' },
        accent: { DEFAULT: '#F5A524', soft: '#FDF1D8' },
        berry: '#B3202E',
        ink: '#15201A',
        muted: '#4D5A51',
        line: '#DDE4DA',
        surface: '#FFFFFF',
        canvas: '#F5F7F2',
        success: '#15803D',
        warning: '#B45309',
        danger: '#B91C1C',
        info: '#1D4ED8',
      },
      fontFamily: {
        // Gloock: large display words on the shop pages only. Figtree: everything else.
        display: ['Gloock', 'Georgia', 'serif'],
        heading: ['Figtree', 'system-ui', 'sans-serif'],
        sans: ['Figtree', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        // Fluid sizes: phone to desktop.
        hero: [
          'clamp(3rem, 1.4rem + 5.4vw, 6.5rem)',
          { lineHeight: '0.95', letterSpacing: '-0.02em' },
        ],
        section: [
          'clamp(2.5rem, 1.7rem + 2.8vw, 4.5rem)',
          { lineHeight: '1', letterSpacing: '-0.015em' },
        ],
        page: [
          'clamp(2.25rem, 1.8rem + 1.6vw, 3.5rem)',
          { lineHeight: '1.05', letterSpacing: '-0.01em' },
        ],
      },
      borderRadius: {
        input: '12px',
        card: '18px',
        tile: '28px',
        hero: '32px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(21,32,26,.05), 0 0 0 1px rgba(21,32,26,.04)',
        lift: '0 18px 40px -18px rgba(21,32,26,.28)',
        modal: '0 24px 60px -20px rgba(21,32,26,.35)',
      },
      transitionTimingFunction: {
        // Stronger than the built-in curves (emil-design-eng): quick start, soft landing.
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
        drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
      keyframes: {
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(18px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'fruit-in': {
          from: { opacity: '0', transform: 'translateY(28px) rotate(-8deg) scale(0.94)' },
          to: { opacity: '1', transform: 'none' },
        },
        'page-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'none' },
        },
        pop: {
          '0%': { transform: 'scale(1)' },
          '40%': { transform: 'scale(1.2)' },
          '100%': { transform: 'scale(1)' },
        },
        'menu-in': {
          from: { opacity: '0', transform: 'translateY(-8px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        'rise-in': 'rise-in 700ms cubic-bezier(0.23, 1, 0.32, 1) both',
        'fruit-in': 'fruit-in 900ms cubic-bezier(0.23, 1, 0.32, 1) both',
        'page-in': 'page-in 260ms cubic-bezier(0.23, 1, 0.32, 1) both',
        pop: 'pop 320ms cubic-bezier(0.23, 1, 0.32, 1)',
        'menu-in': 'menu-in 220ms cubic-bezier(0.23, 1, 0.32, 1) both',
      },
    },
  },
  plugins: [],
};
