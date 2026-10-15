import { defineConfig, loadEnv } from "vite";
import { Buffer } from "node:buffer";
import react from "@vitejs/plugin-react";
import path from "node:path";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  let role = null;
  if (key && !key.startsWith("sb_")) {
    try {
      role = JSON.parse(
        Buffer.from(key.split(".")[1], "base64url").toString(),
      ).role;
    } catch {
      role = "invalid";
    }
  }
  if (
    key.startsWith("sb_secret_") ||
    role === "service_role" ||
    (key && !key.startsWith("sb_publishable_") && role !== "anon")
  ) {
    throw new Error(
      "Only a Supabase public publishable/anon key may be bundled. Remove the private key from VITE_ configuration.",
    );
  }
  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    server: {
      host: "0.0.0.0",
      port: 5173,
      strictPort: false,
      allowedHosts: true,
      hmr: { protocol: "ws", host: undefined, clientPort: undefined },
    },
    preview: {
      host: "0.0.0.0",
      port: 4173,
      allowedHosts: true,
    },
    worker: { format: "es" },
    build: {
      target: "es2020",
      cssCodeSplit: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          // Rolldown expects a function here, not the object shorthand.
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("@mlc-ai/")) return "vendor-local-ai";
            if (id.includes("@assistant-ui/") || id.includes("assistant-cloud"))
              return "vendor-robot";
            if (
              [
                "react-markdown",
                "remark-",
                "rehype-",
                "unified",
                "micromark",
                "mdast-",
                "hast-",
                "unist-",
                "vfile",
                "property-information",
                "html-url-attributes",
                "decode-named-character-reference",
                "character-entities",
              ].some((pkg) => id.includes(`/node_modules/${pkg}`))
            )
              return "vendor-robot-markdown";

            if (
              /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(
                id,
              )
            )
              return "vendor-react";
            if (id.includes("framer-motion") || id.includes("motion-dom"))
              return "vendor-motion";
            if (
              id.includes("recharts") ||
              id.includes("d3-") ||
              id.includes("victory-vendor")
            )
              return "vendor-charts";
            if (id.includes("zustand") || id.includes("@tanstack"))
              return "vendor-state";
            if (id.includes("lucide-react")) return "vendor-icons";
            return "vendor";
          },
        },
      },
    },
  };
});
