/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: "#12372A",
          800: "#1B4D3C",
          950: "#0C251C",
        },
        burgundy: {
          DEFAULT: "#722F37",
          700: "#8A3B44",
          900: "#562229",
        },
        cream: {
          DEFAULT: "#FFF8E7",
          100: "#FFFDF7",
          200: "#F5EAD0",
        },
        gold: {
          DEFAULT: "#D4AF37",
          200: "#F2E3AE",
          600: "#B89424",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
