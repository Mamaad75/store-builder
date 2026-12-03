import { unzipSync } from "fflate";

/**
 * A small, dependency-light reader for .xlsx workbooks (Office Open XML): the sheets by name, each as rows of cell values (string,
 * number, boolean or null). Enough for importing a product list exported by another shop builder; no styles, formulas are read as their
 * cached value, dates stay serial numbers. Runs in the browser and in Node (pure string parsing, no DOM).
 *
 * The file is untrusted: its size, the unzipped size, the number of sheets, rows and columns are bounded, and only the few parts a
 * workbook needs are unzipped at all.
 */
export const XLSX_LIMITS = { fileBytes: 10 * 1024 * 1024, unzippedBytes: 60 * 1024 * 1024, sheets: 20, rows: 20_000, columns: 200 } as const;

export type Cell = string | number | boolean | null;
export interface Sheet {
  name: string;
  rows: Cell[][];
}

export class XlsxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XlsxError";
  }
}

const decoder = new TextDecoder("utf-8");

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e] ?? m;
  });
}

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? decodeXml(m[1]!) : null;
};

/** The text of every <t> inside an element (rich text has several runs), joined; phonetic runs (<rPh>) are left out. */
const textOf = (xml: string): string => {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of clean.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) out += m[1] !== undefined ? decodeXml(m[1]) : "";
  return out;
};

/** "AB12" -> 27 (zero-based column index); null when it is not a cell reference. */
export function columnIndex(ref: string): number | null {
  const m = /^([A-Z]{1,3})\d+$/.exec(ref);
  if (!m) return null;
  let n = 0;
  for (const ch of m[1]!) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function parseSheet(xml: string, shared: string[]): Cell[][] {
  const rows: Cell[][] = [];
  for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
    if (rows.length >= XLSX_LIMITS.rows) throw new XlsxError(`فایل بیش از ${XLSX_LIMITS.rows.toLocaleString("fa-IR")} ردیف دارد.`);
    const r = Number(attr(rm[1] ?? rm[3] ?? "", "r"));
    const index = Number.isInteger(r) && r >= 1 && r <= XLSX_LIMITS.rows ? r - 1 : rows.length;
    const row: Cell[] = [];
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = cm[1]!;
      const body = cm[2] ?? "";
      const ref = attr(tag, "r");
      const col = ref ? columnIndex(ref) : row.length;
      if (col === null || col >= XLSX_LIMITS.columns) continue;
      const type = attr(tag, "t") ?? "n";
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value: Cell = null;
      if (type === "s") value = v !== undefined ? (shared[Number(v)] ?? null) : null;
      else if (type === "inlineStr") value = textOf(/<is>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? "");
      else if (type === "str") value = v !== undefined ? decodeXml(v) : null;
      else if (type === "b") value = v === "1";
      else if (type === "e") value = null;
      else if (v !== undefined) {
        const n = Number(decodeXml(v));
        value = Number.isFinite(n) ? n : decodeXml(v);
      }
      while (row.length < col) row.push(null);
      row[col] = value;
    }
    while (rows.length < index) rows.push([]);
    rows[index] = row;
  }
  return rows;
}

/** Reads every sheet of an .xlsx file, in workbook order. Throws XlsxError (a Persian message) for anything that is not a usable workbook. */
export function readXlsx(bytes: Uint8Array): Sheet[] {
  if (bytes.byteLength > XLSX_LIMITS.fileBytes) throw new XlsxError("حجم فایل بیش از ۱۰ مگابایت است.");
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new XlsxError("این فایل اکسل (xlsx) نیست. فایل را با پسوند .xlsx ذخیره کنید.");
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        const wanted = f.name === "xl/workbook.xml" || f.name === "xl/_rels/workbook.xml.rels" || f.name === "xl/sharedStrings.xml" || /^xl\/worksheets\/[^/]+\.xml$/.test(f.name);
        if (!wanted) return false;
        total += f.originalSize;
        if (total > XLSX_LIMITS.unzippedBytes) throw new XlsxError("محتوای فایل بیش از حد بزرگ است.");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof XlsxError) throw e;
    throw new XlsxError("فایل خراب است یا اکسل (xlsx) نیست.");
  }
  const text = (name: string) => (files[name] ? decoder.decode(files[name]) : null);
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw new XlsxError("این فایل اکسل (xlsx) نیست. فایل را با پسوند .xlsx ذخیره کنید.");

  const rels = new Map<string, string>();
  for (const m of (text("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(m[1]!, "Id");
    const target = attr(m[1]!, "Target");
    if (id && target) rels.set(id, target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  }
  const shared: string[] = [];
  for (const m of (text("xl/sharedStrings.xml") ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)) shared.push(textOf(m[1] ?? ""));

  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    if (sheets.length >= XLSX_LIMITS.sheets) break;
    const name = attr(m[1]!, "name") ?? `Sheet${sheets.length + 1}`;
    const rid = attr(m[1]!, "r:id");
    const path = rid ? rels.get(rid) : undefined;
    const xml = path ? text(path) : null;
    if (xml) sheets.push({ name, rows: parseSheet(xml, shared) });
  }
  if (sheets.length === 0) throw new XlsxError("در این فایل هیچ برگه‌ای (sheet) پیدا نشد.");
  return sheets;
}
