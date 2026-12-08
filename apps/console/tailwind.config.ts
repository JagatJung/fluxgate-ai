import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        aws: {
          navy: '#0f1b2a',
          navyBorder: '#232f3e',
          canvas: '#f2f3f3',
          surface: '#ffffff',
          subHeader: '#fafafa',
          border: '#d5dbdb',
          divider: '#eaeded',
          ink: '#16191f',
          muted: '#545b64',
          orange: '#ec7211',
          orangeHover: '#eb5f07',
          blue: '#0073bb',
          green: '#037f0c',
          greenBg: '#f2f8f0',
          amber: '#8d6605',
          amberBg: '#fffce8',
          red: '#d13212',
          redBg: '#fdf3f1',
        },
        swagger: {
          post: '#49cc90',
          get: '#61affe',
          admin: '#fca130',
        },
      },
    },
  },
  plugins: [],
};

export default config;
