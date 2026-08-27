import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B1220',
        mist: '#F3F6F4',
        tide: '#0F766E',
        ember: '#C2410C',
        sand: '#E7EEE9',
      },
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        mesh: 'radial-gradient(1200px 600px at 10% -10%, rgba(15,118,110,0.18), transparent), radial-gradient(900px 500px at 90% 0%, rgba(194,65,12,0.12), transparent), linear-gradient(180deg, #F7FAF8 0%, #EEF4F1 100%)',
      },
    },
  },
  plugins: [],
};

export default config;
