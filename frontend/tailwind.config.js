/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#09090B",
        surface: {
          1: "#111116",
          2: "#18181F",
          3: "#22222C",
        },
        border: {
          subtle: "#27272A",
          strong: "#3F3F46",
        },
        accent: {
          DEFAULT: "#F43F5E",
          hover: "#E11D48",
          muted: "rgba(244, 63, 94, 0.14)",
        },
        ink: {
          primary: "#FAFAFA",
          secondary: "#A1A1AA",
          muted: "#71717A",
        },
        status: {
          success: "#10B981",
          warning: "#F59E0B",
          danger: "#EF4444",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
