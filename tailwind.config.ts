import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#0B0D12",
        charcoal: "#141821",
        panel: "#1A1F2B",
        metal: "#242A38",
        gold: { DEFAULT: "#D4AF37", amber: "#F59E0B" },
        crimson: "#E11D48",
      },
      fontFamily: {
        sans: ["var(--font-prompt)", "var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        hud: "0 10px 30px -8px rgba(0, 0, 0, 0.72), 0 2px 8px rgba(0, 0, 0, 0.45)",
      },
    },
  },
  plugins: [],
};

export default config;
