import http from "node:http";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
  ".md": "text/plain; charset=utf-8",
};

export function createGalleryServer(getBuild) {
  return http.createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405);
      response.end();
      return;
    }
    try {
      const rawPath = request.url.split("?")[0];
      const decoded = decodeURIComponent(rawPath);
      if (
        !decoded.startsWith("/") ||
        /[\\\0]/.test(decoded) ||
        decoded.split("/").some((part) => part === "." || part === "..")
      ) {
        response.writeHead(400);
        response.end("Invalid path");
        return;
      }
      const build = await getBuild();
      let file = decoded.slice(1) || "index.html";
      if (file.endsWith("/")) file += "index.html";
      if (!build.files.has(file) && build.files.has(`${file}.html`))
        file += ".html";
      if (!build.files.has(file) && build.files.has(`${file}/index.html`))
        file += "/index.html";
      const bytes = build.files.get(file);
      if (!bytes) {
        const locale = decoded.split("/")[1];
        const errorPage =
          build.files.get(`${locale}/404.html`) || build.files.get("404.html");
        response.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        response.end(
          request.method === "HEAD" ? undefined : errorPage || "Not found",
        );
        return;
      }
      const suffix = file.slice(file.lastIndexOf("."));
      response.setHeader(
        "Content-Type",
        types[suffix] || "text/plain; charset=utf-8",
      );
      response.setHeader("Content-Length", bytes.length);
      response.writeHead(200);
      response.end(request.method === "HEAD" ? undefined : bytes);
    } catch (error) {
      console.error(error.message);
      response.writeHead(error instanceof URIError ? 400 : 503, {
        "Content-Type": "text/plain; charset=utf-8",
      });
      response.end(
        error instanceof URIError
          ? "Invalid path"
          : "Build failed. See the development terminal.",
      );
    }
  });
}
