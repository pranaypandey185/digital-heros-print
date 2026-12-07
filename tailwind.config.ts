import type { Config } from "tailwindcss";

// Palette: concrete-grey base, ink text, one "registration blue" accent for every CTA.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#E7E8E3",
        surface: "#F4F5F1",
        ink: "#15181B",
        muted: "#5B6067",
        line: "#C6C8C1",
        signal: { DEFAULT: "#0A4DFF", dark: "#0836B8", tint: "#DCE5FF" },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
