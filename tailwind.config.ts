import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#eef2f8",
          100: "#d6e0f0",
          200: "#b0c3e2",
          300: "#82a0cf",
          400: "#547bb8",
          500: "#345c9b",
          600: "#244478",
          700: "#1b335c",
          800: "#132544",
          900: "#0c182e",
          950: "#070f1d",
        },
      },
    },
  },
  plugins: [],
};

export default config;
