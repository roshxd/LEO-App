/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#1D3A5C', 600: '#25476F', 50: '#EEF2F7' },
        teal: { DEFAULT: '#1F8A7A', 700: '#1A7466', 50: '#E4F2EF', 100: '#CDE9E3' },
        ink: { DEFAULT: '#1B2B40', soft: '#55657A', faint: '#8593A6' },
        line: '#E3E9F0',
        canvas: '#F3F6FA',
        coral: { DEFAULT: '#D5583F', 50: '#FBE7E2' },
        sun: { DEFAULT: '#E8A33A', 50: '#FDF1DC' },
        tier: {
          low: '#5FB58C', lowbg: '#E1F3EA', lowtx: '#1F7A52',
          mild: '#F0C35E', mildbg: '#FFF2D3', mildtx: '#93650C',
          mod: '#EE9A6E', modbg: '#FCE5D9', modtx: '#B44D27',
          high: '#DE6A57', highbg: '#FADDD8', hightx: '#A8352A',
        },
      },
      fontFamily: {
        sans: ['"Nunito Sans Variable"', '"Nunito Sans"', 'system-ui', 'sans-serif'],
        read: ['"Lexend Variable"', 'Lexend', '"Nunito Sans Variable"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(27,43,64,0.04), 0 4px 16px rgba(27,43,64,0.05)',
        lift: '0 2px 4px rgba(27,43,64,0.06), 0 10px 28px rgba(27,43,64,0.10)',
      },
      borderRadius: { xl2: '18px' },
      keyframes: {
        wave: { '0%,100%': { transform: 'scaleY(0.35)' }, '50%': { transform: 'scaleY(1)' } },
        pulsering: { '0%': { transform: 'scale(1)', opacity: 0.55 }, '100%': { transform: 'scale(1.6)', opacity: 0 } },
        pop: { '0%': { transform: 'scale(0.9)', opacity: 0 }, '100%': { transform: 'scale(1)', opacity: 1 } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
        drift: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(40px)' } },
        shake: { '0%,100%': { transform: 'translateX(0)' }, '25%': { transform: 'translateX(-6px)' }, '75%': { transform: 'translateX(6px)' } },
      },
      animation: {
        wave: 'wave 0.9s ease-in-out infinite',
        pulsering: 'pulsering 1.4s ease-out infinite',
        pop: 'pop 0.25s ease-out',
        floaty: 'floaty 3s ease-in-out infinite',
        drift: 'drift 18s ease-in-out infinite alternate',
        shake: 'shake 0.3s ease-in-out',
      },
    },
  },
  plugins: [],
};
