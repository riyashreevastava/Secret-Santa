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
      keyframes: {
        "float-gentle": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
        twinkle: {
          "0%, 100%": { opacity: "0.35", transform: "scale(0.95)" },
          "50%": { opacity: "0.95", transform: "scale(1.1)" },
        },
        "snow-drift": {
          "0%": { transform: "translateY(-10%) translateX(0px)", opacity: "0" },
          "15%": { opacity: "0.7" },
          "85%": { opacity: "0.7" },
          "100%": { transform: "translateY(115%) translateX(14px)", opacity: "0" },
        },
      },
      animation: {
        "float-gentle": "float-gentle 4.5s ease-in-out infinite",
        twinkle: "twinkle 3.2s ease-in-out infinite",
        "snow-drift": "snow-drift 10s linear infinite",
      },
    },
  },
  plugins: [],
};
