import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: {
          bg: "#FAF6F0",
          surface: "#FFFDF9",
          muted: "#EFE8DC"
        },
        ink: {
          DEFAULT: "#433228",
          primary: "#433228",
          secondary: "#7B685B"
        },
        terracotta: {
          DEFAULT: "#C86446",
          soft: "#F4DDD4"
        },
        olive: {
          DEFAULT: "#5F734C",
          mid: "#98AD83",
          soft: "#DCE5D2"
        },
        amber: {
          warm: "#D49A45",
          soft: "#F7E7C8"
        },
        night: {
          blue: "#2C3E58"
        },
        water: {
          sky: "#4E82A6",
          soft: "#DFECF4"
        }
      },
      boxShadow: {
        warm: "0 6px 20px -12px rgba(67, 50, 40, 0.14)",
        dock: "0 -6px 24px -10px rgba(67, 50, 40, 0.14)",
        tactile: "0 3px 0 0 #433228",
        "tactile-sm": "0 2px 0 0 #433228"
      },
      fontFamily: {
        sans: ["'Gabarito Variable'", "system-ui", "-apple-system", "sans-serif"]
      }
    }
  },
  plugins: []
};

export default config;
