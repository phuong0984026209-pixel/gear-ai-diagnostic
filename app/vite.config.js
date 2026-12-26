import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// 注意：outDir 保持喺 app/dist，唔可以直接指去 repo root（避免清空 classic.html 等檔案）。
// Build 完由 scripts/build-root.mjs 複製 dist/index.html 去 repo root index.html。
export default defineConfig({
  base: "./",
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    sourcemap: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
