import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

const packageMetadata = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8")
) as { version: string };
const buildNumber = process.env.AIHUB_BUILD_NUMBER?.trim() || "local";

export default {
  main: {},
  preload: {
    build: {
      rolldownOptions: {
        input: {
          index: fileURLToPath(new URL("./src/preload/index.ts", import.meta.url)),
          googleAuthPage: fileURLToPath(new URL("./src/preload/googleAuthPage.ts", import.meta.url))
        },
        output: {
          entryFileNames: "[name].js"
        }
      }
    }
  },
  renderer: {
    plugins: [react()],
    define: {
      __APP_VERSION__: JSON.stringify(packageMetadata.version),
      __APP_BUILD__: JSON.stringify(buildNumber)
    }
  }
};
