import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp4": "video/mp4",
  ".png": "image/png",
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", "http://localhost");
  const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  const file = resolve(root, requested);
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  try {
    const fileStat = await stat(file);
    const contentType = types[extname(file)] || "application/octet-stream";
    if (request.method === "HEAD") {
      response.writeHead(200, {
        "Accept-Ranges": "bytes",
        "Content-Length": fileStat.size,
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
      });
      response.end();
      return;
    }
    const range = request.headers.range;
    if (range && extname(file) === ".mp4") {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        response.writeHead(416);
        response.end();
        return;
      }
      const start = Number(match[1] || 0);
      const end = Math.min(Number(match[2] || fileStat.size - 1), fileStat.size - 1);
      if (start > end || start >= fileStat.size) {
        response.writeHead(416, { "Content-Range": "bytes */" + fileStat.size });
        response.end();
        return;
      }
      response.writeHead(206, {
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Range": "bytes " + start + "-" + end + "/" + fileStat.size,
        "Content-Type": "video/mp4",
        "X-Content-Type-Options": "nosniff",
      });
      createReadStream(file, { start, end }).pipe(response);
      return;
    }
    const body = await readFile(file);
    response.writeHead(200, {
      "Accept-Ranges": "bytes",
      "Content-Length": body.length,
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
    });
    response.end(body);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end(error.code === "ENOENT" ? "Not found" : "Server error");
  }
});

function listenOnAvailablePort(candidate) {
  server.once("error", (error) => {
    if (error.code === "EADDRINUSE" && !process.env.PORT && candidate < 65535) {
      listenOnAvailablePort(candidate + 1);
      return;
    }
    throw error;
  });
  server.listen(candidate, "127.0.0.1", () => {
    console.log("Curtain Call is available at http://127.0.0.1:" + candidate);
  });
}

listenOnAvailablePort(port);
