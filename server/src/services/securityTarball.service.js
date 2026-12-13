import zlib from "zlib";

const SKIP_BINARY_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg", ".woff", ".woff2",
  ".ttf", ".eot", ".otf", ".mp4", ".mp3", ".wav", ".pdf", ".zip", ".gz",
  ".tar", ".exe", ".dll", ".so", ".dylib", ".wasm", ".pyc", ".jar", ".class",
]);

const SKIP_DIR_SEGMENTS = [
  "node_modules/", ".git/", ".next/", "dist/", "build/", "out/",
  "coverage/", ".turbo/", ".cache/", "__pycache__/", "vendor/", ".venv/", "venv/",
];

const SOURCE_CODE_EXT = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx",
  ".py", ".go", ".java", ".kt", ".rb", ".php", ".rs", ".sql",
  ".json", ".yml", ".yaml", ".toml", ".env", ".prisma",
]);

function readOctal(buf, start, len) {
  const str = buf.toString("ascii", start, start + len).replace(/\0.*$/, "").trim();
  if (!str) return 0;
  return Number.parseInt(str, 8) || 0;
}

function getExtLower(filePath) {
  const dot = filePath.lastIndexOf(".");
  if (dot === -1) return "";
  return filePath.slice(dot).toLowerCase();
}

function shouldKeepFile(relPath, size) {
  if (!relPath || relPath.endsWith("/")) return false;
  if (size <= 0 || size > 350 * 1024) return false;
  const lower = relPath.toLowerCase();
  if (SKIP_DIR_SEGMENTS.some((seg) => lower.includes(seg))) return false;
  if (lower.endsWith("package-lock.json") || lower.endsWith("yarn.lock") || lower.endsWith("pnpm-lock.yaml")) {
    return false;
  }
  const ext = getExtLower(lower);
  if (SKIP_BINARY_EXT.has(ext)) return false;
  if (ext && !SOURCE_CODE_EXT.has(ext) && !lower.endsWith("dockerfile")) return false;
  return true;
}

/**
 * Unpacks a GitHub `.tar.gz` archive buffer purely in Node with bounded memory,
 * returning a Map of repo-relative file paths -> UTF-8 source text.
 */
export function unpackGithubTarball(gzipBuffer, { maxFiles = 280, maxTotalBytes = 6 * 1024 * 1024 } = {}) {
  const tarBuf = zlib.gunzipSync(gzipBuffer, { maxOutputLength: 48 * 1024 * 1024 });
  const files = new Map();
  let offset = 0;
  let totalTextBytes = 0;
  let longNameOverride = null;

  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    // Two consecutive 512-byte zero blocks signal end-of-archive
    let isZeroBlock = true;
    for (let i = 0; i < 512; i += 1) {
      if (header[i] !== 0) {
        isZeroBlock = false;
        break;
      }
    }
    if (isZeroBlock) break;

    const typeFlag = String.fromCharCode(header[156] || 48);
    const size = readOctal(header, 124, 12);
    const nameRaw = header.toString("utf8", 0, 100).replace(/\0.*$/, "");
    const prefixRaw = header.toString("utf8", 345, 500).replace(/\0.*$/, "");
    let fullName = prefixRaw ? `${prefixRaw}/${nameRaw}` : nameRaw;
    if (longNameOverride) {
      fullName = longNameOverride;
      longNameOverride = null;
    }

    offset += 512;
    const dataEnd = offset + size;
    const paddedSize = Math.ceil(size / 512) * 512;

    if (typeFlag === "L" && size > 0 && dataEnd <= tarBuf.length) {
      longNameOverride = tarBuf.toString("utf8", offset, dataEnd).replace(/\0.*$/, "");
    } else if (typeFlag === "x" && size > 0 && dataEnd <= tarBuf.length) {
      const paxText = tarBuf.toString("utf8", offset, dataEnd);
      const pathLine = paxText.split("\n").find((l) => l.includes(" path="));
      if (pathLine) {
        longNameOverride = pathLine.split(" path=")[1]?.trim() || null;
      }
    } else if ((typeFlag === "0" || typeFlag === "\0") && size > 0 && dataEnd <= tarBuf.length) {
      // Strip top-level GitHub tarball directory (e.g. "owner-repo-sha/")
      const firstSlash = fullName.indexOf("/");
      const relPath = firstSlash !== -1 ? fullName.slice(firstSlash + 1) : fullName;

      if (shouldKeepFile(relPath, size)) {
        const slice = tarBuf.subarray(offset, dataEnd);
        if (!slice.includes(0)) {
          if (files.size < maxFiles && totalTextBytes + size <= maxTotalBytes) {
            files.set(relPath, slice.toString("utf8"));
            totalTextBytes += size;
          }
        }
      }
    }

    offset += paddedSize;
  }

  return files;
}
