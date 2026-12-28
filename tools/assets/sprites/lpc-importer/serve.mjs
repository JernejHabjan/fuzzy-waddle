import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL(".", import.meta.url));
const [, , sourceFolder] = process.argv;
const source = sourceFolder ? resolve(sourceFolder) : undefined;
const names = source
  ? (await readdir(source, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && /\.(png|char|txt)$/i.test(entry.name))
      .map((entry) => entry.name)
  : [];
const assets = new Map([
  ["/", ["index.html", "text/html"]],
  ["/styles.css", ["styles.css", "text/css"]],
  ...["app", "layout", "export"].map((name) => ["/" + name + ".mjs", [name + ".mjs", "text/javascript"]])
]);
const port = Number(process.env.LPC_IMPORTER_PORT ?? 4177);

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' blob:; object-src 'none'; frame-ancestors 'none'"
  );
  if (request.method !== "GET") return response.writeHead(405).end();
  if (url.pathname === "/source") {
    return response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(names));
  }
  let file;
  let contentType;
  const asset = assets.get(url.pathname);
  if (asset) {
    file = join(directory, asset[0]);
    contentType = asset[1];
  } else if (url.pathname.startsWith("/source/") && source) {
    let name;
    try {
      name = decodeURIComponent(url.pathname.slice("/source/".length));
    } catch {
      return response.writeHead(400).end();
    }
    if (names.includes(name)) {
      file = join(source, name);
      contentType = name.toLowerCase().endsWith(".png") ? "image/png" : "application/octet-stream";
    }
  }
  if (!file) return response.writeHead(404).end();
  const info = await stat(file).catch(() => undefined);
  if (!info?.isFile()) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": contentType, "Content-Length": info.size });
  const stream = createReadStream(file);
  stream.on("error", () => response.destroy());
  response.on("close", () => stream.destroy());
  stream.pipe(response);
}).listen(port, "127.0.0.1", () => console.log("LPC importer at http://127.0.0.1:" + port));
