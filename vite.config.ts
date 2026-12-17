import { defineConfig } from "vite";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const rootDir = dirname(fileURLToPath(import.meta.url));

// `vite build --mode demo` builds a static, Worker-free demo (simulated bots only)
// for GitHub Pages. The normal build is unchanged.
export default defineConfig(({ mode }) => {
  const demo = mode === "demo";
  return {
    root: resolve(rootDir, "src/frontend"),
    publicDir: resolve(rootDir, "public"),
    base: demo ? "/Ben-s-Office/" : "/",
    build: {
      outDir: resolve(rootDir, demo ? "dist-demo" : "dist"),
      emptyOutDir: true,
      sourcemap: !demo,
      assetsInlineLimit: 0,
      // Vite 8 (Rolldown): manualChunks is no longer applied, use codeSplitting groups.
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: "three-core", test: /node_modules[\\/]three[\\/]build[\\/]three\.core/ },
              { name: "three", test: /node_modules[\\/]three[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/api": "http://127.0.0.1:8787",
      },
    },
  };
});
