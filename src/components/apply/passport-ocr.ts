"use client";

import { looksLikeMrzLine, normaliseMrzLine, parseMrzText, type MrzResult } from "@/lib/apply/mrz";
import type { Block, Line, Worker } from "tesseract.js";

/**
 * OCR in the uploader's browser with tesseract.js (engine and English data
 * are fetched from its CDN on first use and cached by the browser; the
 * images never leave the device for this). One worker is kept per page.
 * PDF scans are turned into images with pdf.js first, also in the browser.
 */
export type OcrProgress = (label: string, pct: number) => void;

/**
 * Two kinds of reading data. "mrz" is trained on the passport typeface
 * (OCR-B) and its "<" fillers, which general English data misreads as K, L or
 * C; it is served from this site (public/ocr). "eng" reads ordinary print,
 * such as a PAN card, and comes from the tesseract.js CDN.
 */
type Reader = "mrz" | "eng";
const workers: Partial<Record<Reader, Promise<Worker>>> = {};
let progressSink: OcrProgress | null = null;

function describe(m: { status?: string; progress?: number }): string | null {
  const pct = typeof m.progress === "number" ? Math.round(m.progress * 100) : null;
  switch (m.status) {
    case "loading tesseract core":
      return `Loading reader${pct !== null ? ` ${pct}%` : ""}`;
    case "initializing tesseract":
    case "initializing api":
      return "Starting reader";
    case "loading language traineddata":
      return `Downloading reading data${pct !== null ? ` ${pct}%` : ""}`;
    case "recognizing text":
      return `Reading${pct !== null ? ` ${pct}%` : ""}`;
    default:
      return null;
  }
}

async function getWorker(kind: Reader, onProgress?: OcrProgress): Promise<Worker> {
  progressSink = onProgress ?? null;
  if (!workers[kind]) {
    onProgress?.("Loading reader", 3);
    // Test hook: a page can point the engine at self-hosted files instead of the CDN.
    const overrides = (globalThis as unknown as { __tesseractOptions?: Record<string, unknown> }).__tesseractOptions ?? {};
    const own = kind === "mrz" ? { langPath: new URL("/ocr", window.location.origin).href } : {};
    workers[kind] = import("tesseract.js")
      .then(({ createWorker }) =>
        createWorker(kind, 1, {
          ...own,
          ...overrides,
          logger: (m: { status?: string; progress?: number }) => {
            const label = describe(m);
            if (!label) return;
            const base = m.status === "loading language traineddata" ? 10 : m.status === "recognizing text" ? 55 : 5;
            progressSink?.(label, base + Math.round((m.progress ?? 0) * (m.status === "recognizing text" ? 40 : 35)));
          },
        }),
      )
      .catch((e) => {
        delete workers[kind];
        throw new Error(`the reader could not be loaded (${e instanceof Error ? e.message : String(e)})`);
      });
  }
  return workers[kind]!;
}

/** Something that can be drawn on a canvas: a decoded photo, or a rendered PDF page. */
type Raster = ImageBitmap | HTMLCanvasElement;

/** Where the PDF engine's worker and image decoders are served from (copied out of pdfjs-dist by scripts/copy-pdfjs.mjs). */
const PDF_ASSETS = "/pdfjs/";
/** A scan rarely has the passport after the first pages; reading more only costs time. */
const PDF_MAX_PAGES = 3;

async function isPdf(src: Blob): Promise<boolean> {
  if (src.type === "application/pdf") return true;
  const head = new Uint8Array(await src.slice(0, 4).arrayBuffer());
  return head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
}

type PdfLib = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfLib: Promise<PdfLib> | null = null;
function getPdfLib(): Promise<PdfLib> {
  if (!pdfLib) {
    pdfLib = import("pdfjs-dist/legacy/build/pdf.mjs")
      .then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = `${PDF_ASSETS}pdf.worker.min.mjs`;
        return lib;
      })
      .catch((e) => {
        pdfLib = null;
        throw new Error(`the PDF reader could not be loaded (${e instanceof Error ? e.message : String(e)})`);
      });
  }
  return pdfLib;
}

/** The first pages of a PDF as images, plus whatever text the file itself carries. */
async function openPdf(src: Blob): Promise<{ pages: HTMLCanvasElement[]; text: string; spaced: string }> {
  const lib = await getPdfLib();
  const task = lib.getDocument({ data: new Uint8Array(await src.arrayBuffer()), wasmUrl: `${PDF_ASSETS}wasm/` });
  const doc = await task.promise;
  const pages: HTMLCanvasElement[] = [];
  let text = "";
  // The same text with a space between the pieces the PDF stores separately (table cells, mostly).
  let spaced = "";
  try {
    for (let n = 1; n <= Math.min(doc.numPages, PDF_MAX_PAGES); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      // About 290 dpi for an A4 page; small pages are enlarged, huge ones kept within memory.
      const scale = Math.max(0.5, Math.min(5, 2400 / Math.max(base.width, 1), 3600 / Math.max(base.height, 1)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      pages.push(canvas);
      const content = await page.getTextContent().catch(() => null);
      if (content)
        for (const item of content.items)
          if ("str" in item) {
            text += item.str + (item.hasEOL ? "\n" : "");
            spaced += item.str + (item.hasEOL ? "\n" : " ");
          }
      text += "\n";
      spaced += "\n";
      page.cleanup();
    }
  } finally {
    void task.destroy();
  }
  return { pages, text, spaced };
}

/** Decode a photo into a bitmap; HEIC cannot be decoded in the browser. */
async function bitmapFor(src: Blob): Promise<ImageBitmap | null> {
  if (src.type === "image/heic" || src.type === "image/heif") return null;
  try {
    return await createImageBitmap(src);
  } catch {
    // Older Safari: go through an <img> element instead.
    const url = URL.createObjectURL(src);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** A photo or a PDF as drawable pages. Empty when the format cannot be decoded here. */
async function rastersFor(src: Blob): Promise<{ pages: Raster[]; text: string; spaced: string; pdf: boolean }> {
  if (await isPdf(src)) return { ...(await openPdf(src)), pdf: true };
  const bitmap = await bitmapFor(src);
  return { pages: bitmap ? [bitmap] : [], text: "", spaced: "", pdf: false };
}
const release = (pages: Raster[]) => pages.forEach((p) => "close" in p && p.close());

/** True when this file can be read in the browser (JPEG / PNG / WebP photo, or a PDF). */
export function canReadLocally(file: File): boolean {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return true;
  return file.type.startsWith("image/") && file.type !== "image/heic" && file.type !== "image/heif";
}

/** The stored copy of a document (the server converts HEIC to JPEG), for reading when the local file is not at hand or cannot be decoded. */
export async function fetchStoredImage(url: string): Promise<Blob> {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error(`could not fetch the uploaded file (${res.status})`);
  return res.blob();
}

/** How much of a read can be trusted: one point per matching check digit; zero when it is not even a name and a number. */
function score(m: MrzResult | null): number {
  if (!m || m.passport_number.length < 6) return 0;
  return 1 + Object.values(m.checks).filter(Boolean).length;
}

/**
 * Reads the passport's machine readable zone from a photo or a PDF scan.
 *
 * The engine reads the two lines reliably only when the letters are a
 * moderate size, and how big they come out depends on how much of the image
 * the passport fills. So the whole page is read at a few widths: one that
 * suits a passport filling the frame, one for a passport on a larger sheet,
 * and last one for a small copy on a sheet. Each is first evened out for
 * lighting and straightened if the page leans. When the lines are found but a
 * check digit fails, just that strip is read again at the letter sizes the
 * engine is best at. Further PDF pages get one pass each. When an upright
 * page shows nothing, it is tried upside down and on each side; a page whose
 * print runs down it is tried on its side first.
 *
 * The first read whose check digits all match wins; otherwise the best
 * partial read is returned. Null when no MRZ is found; the uploader then
 * types the details. Throws when the engine cannot load or the file cannot
 * be decoded.
 */
export async function readPassportMrz(src: Blob, onProgress?: OcrProgress, trace?: string[]): Promise<MrzResult | null> {
  onProgress?.("Preparing the scan", 2);
  const { pages, text, pdf } = await rastersFor(src);
  trace?.push(`${pdf ? "pdf" : "image"}, ${pages.length} page(s), first ${pages[0]?.width ?? 0}x${pages[0]?.height ?? 0}, ${text.trim().length} chars of own text`);
  if (!pages.length) throw new Error("this file format cannot be read here");
  try {
    // A PDF made by software (or already run through a reader) carries the lines as text: exact, and instant.
    const typed = text.trim() ? parseMrzText(text) : null;
    if (typed?.valid) {
      onProgress?.("Done", 100);
      return typed;
    }
    const first = pages[0]!;
    /** The page drawn `width` pixels wide (never enlarged past 2.2 times its own size), optionally turned, and straightened. */
    const lean = new Map<string, number>();
    let note = "";
    /** For the record of a failed read: the longest lines the engine saw, so the cause can be found later. */
    const seen = (text: string) =>
      text
        .split(/\r?\n/)
        .map((l) => normaliseMrzLine(l.replace(/\s+/g, "")))
        .filter((l) => l.length >= 20)
        .sort((a, b) => b.length - a.length)
        .slice(0, 4)
        .map((l) => l.slice(0, 50))
        .join(" | ");
    const at = (p: Raster, width: number, quarterTurns: 0 | 1 | 2 | 3 = 0) => () => {
      const across = quarterTurns % 2 ? p.height : p.width;
      const page = draw(p, { scale: Math.min(2.2, width / across), quarterTurns });
      const key = `${pages.indexOf(p)}:${quarterTurns}`;
      if (!lean.has(key)) lean.set(key, skewOf(page));
      note = `page ${pages.indexOf(p) + 1} ${page.width}x${page.height}${quarterTurns ? ` turned ${quarterTurns * 90}` : ""}${lean.get(key) ? ` lean ${lean.get(key)!.toFixed(1)}` : ""}`;
      return straighten(page, lean.get(key)!);
    };
    const FRAME = 1250; // passport fills the image
    const SHEET = 2000; // passport on a sheet, or a photo with some table around it
    const SMALL = 3200; // small copy on a sheet
    // A sheet taller than it is wide is a scan of a page with the passport somewhere on it.
    const tall = (p: Raster) => p.height > p.width * 1.15;
    const upright = tall(first) ? [at(first, SHEET), at(first, FRAME)] : [at(first, FRAME), at(first, SHEET)];
    for (const p of pages.slice(1)) upright.push(at(p, tall(p) ? SHEET : FRAME));
    const flipped = [at(first, tall(first) ? SHEET : FRAME, 2)];
    const sideways = [at(first, 1700, 1), at(first, 1700, 3)];
    const small = at(first, SMALL);
    // Many scanner apps save the passport lying on its side. Where the print runs down the page, those turns go first.
    const lying = onItsSide(first);
    trace?.push(lying ? "print runs down the page: trying it turned first" : "print runs across the page");
    const order = lying ? [sideways, upright, flipped, [small]] : [upright, flipped, sideways, [small]];

    // The passport-trained data is on this site; if it cannot be fetched, general English data still reads many scans.
    const worker = await getWorker("mrz", onProgress).catch((e) => {
      trace?.push(`passport reading data failed (${e instanceof Error ? e.message : String(e)}), using general data`);
      return getWorker("eng", onProgress);
    });
    // Each pass takes a second or two; a file that shows nothing is given up on rather than kept spinning.
    const deadline = performance.now() + 40_000;
    await worker.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<", preserve_interword_spaces: "0" });
    let best: MrzResult | null = null;
    let tries = 0;
    const keep = (parsed: MrzResult | null) => {
      if (score(parsed) > score(best)) best = parsed;
      return parsed?.valid ? parsed : null;
    };
    const attempt = async (make: () => HTMLCanvasElement): Promise<MrzResult | null> => {
      tries++;
      onProgress?.(tries === 1 ? "Reading passport" : `Reading passport, try ${tries}`, 55);
      const page = make();
      const { data } = await worker.recognize(page, {}, { text: true, blocks: true });
      const whole = keep(parseMrzText(data.text ?? ""));
      trace?.push(`${note}: ${whole ? "read" : seen(data.text ?? "") || "nothing"}`);
      if (whole) return whole;
      // The lines were seen but not read cleanly: read just that strip again, at the letter sizes the engine is best at.
      const zone = mrzZone(data.blocks ?? []);
      if (!zone) return null;
      for (const letter of [32, 26, 40]) {
        if (performance.now() > deadline) break;
        const { data: close } = await worker.recognize(cut(page, zone, letter / zone.letter));
        const again = keep(parseMrzText(close.text ?? ""));
        trace?.push(`  strip at ${letter}px: ${again ? "read" : seen(close.text ?? "") || "nothing"}`);
        if (again) return again;
      }
      return null;
    };
    const run = async (list: (() => HTMLCanvasElement)[]) => {
      for (const make of list) {
        if (performance.now() > deadline) {
          trace?.push("stopped: time limit");
          break;
        }
        const ok = await attempt(make);
        if (ok) return ok;
      }
      return null;
    };
    for (const list of order) {
      const found = await run(list);
      if (found) {
        onProgress?.("Done", 100);
        return found;
      }
    }
    onProgress?.("Done", 100);
    return best;
  } finally {
    release(pages);
  }
}

/** Reads the 10-character PAN (ABCDE1234F) off a PAN card photo or PDF. Null when none is found. */
export async function readPanNumber(src: Blob, onProgress?: OcrProgress): Promise<string | null> {
  const { pages, text } = await rastersFor(src).catch(() => ({ pages: [] as Raster[], text: "" }));
  const first = pages[0];
  if (!first) return null;
  const pick = (raw: string) => {
    const t = raw.toUpperCase().replace(/[^A-Z0-9\n ]/g, "");
    // Fourth letter is the holder type (P person, C company, …); the fifth is the surname initial.
    const m = t.match(/\b([A-Z]{3}[ABCFGHLJPTK][A-Z][0-9]{4}[A-Z])\b/) ?? t.replace(/\s+/g, "").match(/([A-Z]{5}[0-9]{4}[A-Z])/);
    return m ? m[1]! : null;
  };
  try {
    const typed = text.trim() ? pick(text) : null;
    if (typed) return typed;
    const canvas = draw(first, { scale: Math.min(2, 2200 / first.width) });
    const worker = await getWorker("eng", onProgress);
    await worker.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ", preserve_interword_spaces: "1" });
    onProgress?.("Reading PAN card", 55);
    const { data } = await worker.recognize(canvas);
    onProgress?.("Done", 100);
    return pick(data.text ?? "");
  } finally {
    release(pages);
  }
}

/**
 * The text of a document such as an air ticket. A PDF made by an airline or
 * an agency carries its text, which is exact and instant; a scan or a photo
 * is read page by page with the general reading data, and `scanned` says so
 * (that text can have look-alike letters swapped).
 */
export async function readDocumentText(src: Blob, onProgress?: OcrProgress): Promise<{ text: string; scanned: boolean }> {
  onProgress?.("Opening the file", 2);
  const { pages, text, spaced } = await rastersFor(src);
  if (!pages.length) throw new Error("this file format cannot be read here");
  try {
    // Enough real words in the PDF itself: no need to read the picture of it.
    if ((spaced.match(/[A-Za-z]{3,}/g)?.length ?? 0) >= 12) {
      onProgress?.("Done", 100);
      return { text: `${spaced}\n${text}`, scanned: false };
    }
    const worker = await getWorker("eng", onProgress);
    await worker.setParameters({ tessedit_char_whitelist: "", preserve_interword_spaces: "1" });
    let out = "";
    for (const [i, p] of pages.entries()) {
      onProgress?.(pages.length > 1 ? `Reading page ${i + 1} of ${pages.length}` : "Reading the ticket", 55);
      const { data } = await worker.recognize(draw(p, { scale: Math.min(2, 2000 / p.width) }));
      out += `${data.text ?? ""}\n`;
    }
    onProgress?.("Done", 100);
    return { text: out, scanned: true };
  } finally {
    release(pages);
  }
}

type Zone = { x0: number; y0: number; x1: number; y1: number; letter: number };

/** Where the two machine-readable lines sit on a page the engine has just read, and how tall their letters are there. */
function mrzZone(blocks: Block[]): Zone | null {
  const rows = blocks
    .flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
    .filter((l) => looksLikeMrzLine(l.text))
    .sort((a, b) => a.bbox.y0 - b.bbox.y0);
  if (!rows.length) return null;
  const tall = (l: Line) => l.bbox.y1 - l.bbox.y0;
  // The pair that sits closest together; a lone line is taken with room for its partner above and below.
  let pair: Line[] = [rows[0]!];
  for (let i = 0; i < rows.length - 1; i++) {
    const gap = rows[i + 1]!.bbox.y0 - rows[i]!.bbox.y1;
    if (gap < tall(rows[i]!) * 2) {
      pair = [rows[i]!, rows[i + 1]!];
      break;
    }
  }
  const letter = Math.max(8, Math.min(...pair.map(tall)));
  const pad = pair.length === 2 ? letter * 0.8 : letter * 2.6;
  return { x0: Math.min(...pair.map((l) => l.bbox.x0)) - letter, y0: Math.min(...pair.map((l) => l.bbox.y0)) - pad, x1: Math.max(...pair.map((l) => l.bbox.x1)) + letter, y1: Math.max(...pair.map((l) => l.bbox.y1)) + pad, letter };
}

/** A zone of a prepared page on its own, resized by `scale`, on white. */
function cut(page: HTMLCanvasElement, z: Zone, scale: number): HTMLCanvasElement {
  const x0 = Math.max(0, Math.floor(z.x0));
  const y0 = Math.max(0, Math.floor(z.y0));
  const w = Math.min(page.width, Math.ceil(z.x1)) - x0;
  const h = Math.min(page.height, Math.ceil(z.y1)) - y0;
  const k = Math.max(0.2, Math.min(4, scale));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(w * k));
  out.height = Math.max(1, Math.round(h * k));
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(page, x0, y0, w, h, 0, 0, out.width, out.height);
  return out;
}

function draw(src: Raster, opts: { scale: number; crop?: { top: number; bottom: number }; quarterTurns?: 0 | 1 | 2 | 3 }): HTMLCanvasElement {
  const top = Math.floor(src.height * (opts.crop?.top ?? 0));
  const bottom = Math.floor(src.height * (opts.crop?.bottom ?? 1));
  const srcH = Math.max(1, bottom - top);
  const w = Math.max(1, Math.round(src.width * opts.scale));
  const h = Math.max(1, Math.round(srcH * opts.scale));
  const turns = opts.quarterTurns ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = turns % 2 ? h : w;
  canvas.height = turns % 2 ? w : h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  if (turns) {
    // Turn the scan upright: one, two or three quarter turns clockwise.
    ctx.translate(turns === 3 ? 0 : turns === 1 ? h : w, turns === 1 ? 0 : turns === 2 ? h : w);
    ctx.rotate((turns * Math.PI) / 2);
  }
  ctx.drawImage(src, 0, top, src.width, srcH, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  flatten(img.data, canvas.width, canvas.height);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Grey, with the lighting evened out: every pixel is divided by the brightness
 * of the paper around it. A shadow across the page, or a dark table around the
 * passport, otherwise decides what the engine takes for ink.
 */
function flatten(d: Uint8ClampedArray, w: number, h: number) {
  const block = Math.max(16, Math.round(Math.max(w, h) / 48));
  const gw = Math.ceil(w / block);
  const gh = Math.ceil(h / block);
  const grey = new Uint8Array(w * h);
  const paper = new Float32Array(gw * gh);
  for (let y = 0, i = 0; y < h; y++) {
    const row = Math.floor(y / block) * gw;
    for (let x = 0; x < w; x++, i++) {
      const g = (0.299 * d[i * 4]! + 0.587 * d[i * 4 + 1]! + 0.114 * d[i * 4 + 2]!) | 0;
      grey[i] = g;
      const cell = row + Math.floor(x / block);
      if (g > paper[cell]!) paper[cell] = g;
    }
  }
  // Brightest point of each block, read between block centres so no seams show.
  const at = (gx: number, gy: number) => Math.max(48, paper[Math.min(gh - 1, Math.max(0, gy)) * gw + Math.min(gw - 1, Math.max(0, gx))]!);
  for (let y = 0, i = 0; y < h; y++) {
    const fy = y / block - 0.5;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    for (let x = 0; x < w; x++, i++) {
      const fx = x / block - 0.5;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const bg = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
      const v = Math.max(0, Math.min(255, ((grey[i]! * 255) / bg - 128) * 1.25 + 128));
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      d[i * 4 + 3] = 255;
    }
  }
}

/**
 * How far the text lines lean, in degrees (positive: they run downhill to the
 * right). For each candidate angle the ink is summed along lines at that
 * angle; at the true angle the lines of text stack into sharp peaks. Zero when
 * the page is straight enough or no angle stands out.
 */
function skewOf(page: HTMLCanvasElement): number {
  const w = Math.min(640, page.width);
  const h = Math.max(1, Math.round((page.height * w) / page.width));
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(page, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4]! < 150) (xs.push(x), ys.push(y));
  if (xs.length < 200) return 0;
  const sharpness = (deg: number) => {
    const sin = Math.sin((deg * Math.PI) / 180);
    const cos = Math.cos((deg * Math.PI) / 180);
    const rows = new Float64Array(w + h + 2);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i]! * cos - xs[i]! * sin) + w]!++;
    let sum = 0;
    for (let i = 0; i < rows.length; i++) sum += rows[i]! * rows[i]!;
    return sum;
  };
  const flat = sharpness(0);
  let best = 0;
  let top = flat;
  for (let deg = -10; deg <= 10; deg += 0.5) {
    const v = sharpness(deg);
    if (v > top) (top = v), (best = deg);
  }
  for (let deg = best - 0.4; deg <= best + 0.4; deg += 0.1) {
    const v = sharpness(deg);
    if (v > top) (top = v), (best = deg);
  }
  return Math.abs(best) >= 0.6 && top > flat * 1.04 ? best : 0;
}

/**
 * True when the print on the page runs down it rather than across: a scan
 * lying on its side. Lines of print leave the rows of a page alternately dark
 * and empty, so counting dark points row by row gives a spiky profile in the
 * direction the lines run and a flat one across them. Only decides which way
 * round to try first, so a wrong answer costs time, not a read.
 */
function onItsSide(src: Raster): boolean {
  const page = draw(src, { scale: Math.min(1, 900 / Math.max(src.width, src.height)) });
  const w = page.width;
  const h = page.height;
  const d = page.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4]! < 150) (xs.push(x), ys.push(y));
  if (xs.length < 400) return false;
  const spikes = (deg: number, span: number) => {
    const sin = Math.sin((deg * Math.PI) / 180);
    const cos = Math.cos((deg * Math.PI) / 180);
    const rows = new Float64Array(2 * (w + h) + 2);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i]! * cos - xs[i]! * sin) + w + h]!++;
    let sum = 0;
    for (let i = 0; i < rows.length; i++) sum += rows[i]! * rows[i]!;
    return (sum * span) / (xs.length * xs.length);
  };
  let across = 0;
  let down = 0;
  for (let lean = -6; lean <= 6; lean += 1.5) {
    across = Math.max(across, spikes(lean, h));
    down = Math.max(down, spikes(90 + lean, w));
  }
  return down > across * 1.15;
}

/** The page turned by a few degrees so its text lines run level. */
function straighten(page: HTMLCanvasElement, skewDeg: number): HTMLCanvasElement {
  if (!skewDeg) return page;
  const out = document.createElement("canvas");
  out.width = page.width;
  out.height = page.height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((-skewDeg * Math.PI) / 180);
  ctx.drawImage(page, -page.width / 2, -page.height / 2);
  return out;
}
