/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0b1020",
        brand: { DEFAULT: "#4f46e5", soft: "#eef2ff", dark: "#3730a3" },
        yes: { DEFAULT: "#059669", soft: "#ecfdf5" },
        no: { DEFAULT: "#e11d48", soft: "#fff1f2" },
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
