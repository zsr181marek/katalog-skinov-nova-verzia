import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable("x-powered-by");

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const PUBLIC_ASSET_PATTERN = /^\/(?:css|js|img)\/[^\\]+$/;
const PUBLIC_HTML_PATTERN = /^\/(?:[a-z0-9-]+(?:\.html)?)?$/;

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  let normalizedPath;
  try {
    normalizedPath = path.posix.normalize(decodeURIComponent(req.path));
  } catch {
    return res.status(400).send("Bad request");
  }

  if (
    normalizedPath.includes("..") ||
    normalizedPath.includes("/.") ||
    (!PUBLIC_HTML_PATTERN.test(normalizedPath) && !PUBLIC_ASSET_PATTERN.test(normalizedPath))
  ) {
    return res.status(404).send("Not found");
  }

  next();
});

app.use(
  express.static(__dirname, {
    dotfiles: "ignore",
    extensions: ["html"],
    index: "index.html"
  })
);

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
