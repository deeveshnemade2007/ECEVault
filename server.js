require("dotenv").config();
const http = require("http");
const fs = require("fs");
const path = require("path");
const { handleApi } = require("./api/index");

const PORT = Number(process.env.PORT) || 3000;

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".json": "application/json; charset=utf-8",
    ".webp": "image/webp"
};

function handle(req, res) {
    let url;
    try {
        url = new URL(req.url, "http://localhost");
    } catch {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ error: "Invalid URL" }));
    }

    if (url.pathname.startsWith("/api/")) {
        return handleApi(req, res);
    }

    let decodedPath;
    try {
        decodedPath = decodeURIComponent(url.pathname);
    } catch {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ error: "Invalid path" }));
    }

    const requestPath = decodedPath === "/" ? "/index.html" : decodedPath;
    const filePath = path.resolve(__dirname, "." + requestPath);

    if (!filePath.startsWith(__dirname + path.sep)) {
        res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ error: "Forbidden" }));
    }

    fs.readFile(filePath, (error, data) => {
        if (error) {
            res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
            return res.end(JSON.stringify({ error: "Not found" }));
        }

        res.writeHead(200, {
            "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
            "X-Content-Type-Options": "nosniff"
        });
        res.end(data);
    });
}

http.createServer(handle).listen(PORT, () => {
    console.log(`ECEVault listening on http://localhost:${PORT}`);
});
