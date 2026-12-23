import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { wasp } from "wasp/client/vite";

const legacyEntry = fileURLToPath(new URL("./legacy/index.html", import.meta.url));

export default defineConfig({
  plugins: [
    {
      name: "legacy-studio-entry",
      apply: "build",
      enforce: "pre",
      config: () => ({
        environments: { client: { build: { rolldownOptions: { input: [legacyEntry] } } } },
      }),
      // Wasp's HTML loader only handles its own prerendered routes.
      load(id) {
        if (id === legacyEntry) return readFile(id, "utf8");
      },
    },
    wasp(),
    tailwindcss(),
  ],
  server: {
    open: true,
  },
});
