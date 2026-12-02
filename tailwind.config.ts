import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#0A0A0A",
          soft: "#111111",
          card: "#141414",
          line: "#1F1F1F",
        },
        gold: {
          DEFAULT: "#D4AF37",
          light: "#F5D76E",
          dark: "#8C6D1F",
        },
        bone: "#F5F5F0",
        warm: "#A8A29A",
        ok: "#22C55E",
        bad: "#EF4444",
      },
      fontFamily: {
        serif: ['"Playfair Display"', "Georgia", "serif"],
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        gold: "0 0 0 1px rgba(212,175,55,.22), 0 18px 50px -18px rgba(212,175,55,.25)",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "fade-up": "fadeUp .32s ease-out both",
        "fade-in": "fadeIn .25s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
