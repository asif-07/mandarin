// Copies the pdf.js worker and image decoders into public/pdfjs so the browser can load them
// from this site (the passport reader turns PDF scans into images with them). Runs after
// install and before dev/build, so the copies always match the installed pdfjs-dist version.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules", "pdfjs-dist");
const to = join(root, "public", "pdfjs");
if (!existsSync(from)) {
  console.warn("copy-pdfjs: pdfjs-dist is not installed, skipped");
  process.exit(0);
}
mkdirSync(join(to, "wasm"), { recursive: true });
cpSync(join(from, "legacy", "build", "pdf.worker.min.mjs"), join(to, "pdf.worker.min.mjs"));
for (const f of ["jbig2.wasm", "jbig2_nowasm_fallback.js", "openjpeg.wasm", "openjpeg_nowasm_fallback.js", "qcms_bg.wasm"]) cpSync(join(from, "wasm", f), join(to, "wasm", f));
console.log("copy-pdfjs: public/pdfjs is up to date");
