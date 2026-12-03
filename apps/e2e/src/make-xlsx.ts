import { strToU8, zipSync } from "fflate";

/** A minimal real .xlsx (shared strings, numbers, gaps) for import tests; the same parts Excel and Mixin write. Test-only. */
export function makeXlsx(sheets: { name: string; rows: (string | number | null)[][] }[]): Buffer {
  const shared: string[] = [];
  const si = (s: string) => {
    const i = shared.indexOf(s);
    return i >= 0 ? i : shared.push(s) - 1;
  };
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = (i: number) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : "") + String.fromCharCode(65 + (i % 26));
  const files: Record<string, Uint8Array> = {};
  sheets.forEach((sh, k) => {
    const rows = sh.rows
      .map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => (c === null ? "" : typeof c === "number" ? `<c r="${col(ci)}${ri + 1}"><v>${c}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="s"><v>${si(c)}</v></c>`)).join("")}</row>`)
      .join("");
    files[`xl/worksheets/sheet${k + 1}.xml`] = strToU8(`<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`);
  });
  files["xl/workbook.xml"] = strToU8(`<?xml version="1.0"?><workbook><sheets>${sheets.map((s, k) => `<sheet name="${esc(s.name)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join("")}</sheets></workbook>`);
  files["xl/_rels/workbook.xml.rels"] = strToU8(`<?xml version="1.0"?><Relationships>${sheets.map((_, k) => `<Relationship Id="rId${k + 1}" Target="worksheets/sheet${k + 1}.xml"/>`).join("")}</Relationships>`);
  files["xl/sharedStrings.xml"] = strToU8(`<?xml version="1.0"?><sst>${shared.map((s) => `<si><t>${esc(s)}</t></si>`).join("")}</sst>`);
  return Buffer.from(zipSync(files));
}
