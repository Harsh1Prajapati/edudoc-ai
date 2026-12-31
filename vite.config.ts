import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  // Some servers do not know the ending .mjs and then refuse to run the PDF reader.
  build: { rolldownOptions: { output: { assetFileNames: ({ names }) => `assets/${names[0]?.endsWith(".mjs") ? "[name]-[hash].js" : "[name]-[hash][extname]"}` } } },
});
