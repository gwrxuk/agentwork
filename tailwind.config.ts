import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        surface: "#161b22",
        border: "#30363d",
      },
    },
  },
  plugins: [],
};
export default config;
