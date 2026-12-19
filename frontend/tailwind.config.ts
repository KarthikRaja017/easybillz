import type { Config } from "tailwindcss";
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: {
      brand: { DEFAULT: "#6D4AFF", light: "#9878FF", soft: "#EFEAFF", deep: "#4C2ED9" },
      navy: "#0B1030",
      ink: "#171923", muted: "#646B7E", canvas: "#F7F8FC",
      success: "#16A36A", warning: "#E9A23B", danger: "#E05252", accent: "#F97316",
    },
    fontFamily: {
      display: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
      sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
    },
    boxShadow: {
      card: "0 1px 2px rgba(23,25,35,.04),0 10px 28px -14px rgba(109,74,255,.16)",
      lift: "0 2px 4px rgba(23,25,35,.05),0 18px 40px -16px rgba(109,74,255,.28)",
      pop: "0 24px 48px -16px rgba(23,25,35,.22)",
    },
    borderRadius: { xl2: "1.25rem" },
    keyframes: {
      "fade-up": { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "translateY(0)" } },
      marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
      "float-soft": { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
      "pulse-dot": { "0%,100%": { opacity: "1" }, "50%": { opacity: ".35" } },
    },
    animation: {
      "fade-up": "fade-up .6s cubic-bezier(.22,1,.36,1) both",
      marquee: "marquee 38s linear infinite",
      "float-soft": "float-soft 6s ease-in-out infinite",
      "pulse-dot": "pulse-dot 1.6s ease-in-out infinite",
    },
  }},
  plugins: [],
};
export default config;
