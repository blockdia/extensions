import { fileURLToPath } from "node:url";
import { buildGallery, exportBuild } from "./lib/build.js";

const root = fileURLToPath(new URL("../", import.meta.url));
try {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--offline"))
    throw new Error("Usage: npm run build -- [--offline]");
  const build = await buildGallery(root, {
    offline: args.includes("--offline"),
  });
  const output = await exportBuild(root, build);
  console.log(
    `Built ${build.extensions.length} extensions and ${build.files.size} files to ${output}`,
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
