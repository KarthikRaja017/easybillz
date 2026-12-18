import type { Config } from "tailwindcss";
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: {
      brand: { DEFAULT:"#6D4AFF", light:"#9878FF", soft:"#EFEAFF", deep:"#4C2ED9" },
      ink:"#171923", muted:"#747B8C", canvas:"#F8F9FC",
      success:"#16A36A", warning:"#E9A23B", danger:"#E05252", accent:"#F97316",
    },
    fontFamily: { display:["var(--font-jakarta)","sans-serif"], sans:["var(--font-inter)","sans-serif"] },
    boxShadow: { card:"0 1px 2px rgba(23,25,35,.04),0 8px 24px -12px rgba(109,74,255,.14)", pop:"0 24px 48px -16px rgba(23,25,35,.22)" },
    borderRadius: { xl2:"1.25rem" },
  }},
  plugins: [],
};
export default config;
