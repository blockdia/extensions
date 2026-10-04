import { fileURLToPath } from "node:url";
import { loadCatalog } from "./lib/catalog.js";

try {
  const catalog = await loadCatalog(
    fileURLToPath(new URL("../", import.meta.url)),
  );
  console.log(
    `Validated ${catalog.extensions.length} selected extensions. No extension code was executed.`,
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
