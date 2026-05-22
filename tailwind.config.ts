import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17212b",
        muted: "#667085",
        line: "#d7dde5",
        paper: "#f7f8fa",
        bilibili: "#00a1d6",
        coral: "#e45757",
        mint: "#18a058",
        amber: "#b7791f"
      }
    }
  },
  plugins: []
};

export default config;
