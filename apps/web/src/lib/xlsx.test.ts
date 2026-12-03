import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { columnIndex, decodeXml, readXlsx, XlsxError } from "./xlsx";

/** A minimal but real .xlsx (the parts Excel and Mixin write): shared strings, a number, an inline string, a boolean, a gap. */
export function makeXlsx(sheets: { name: string; rows: (string | number | boolean | null)[][] }[], extra: Record<string, Uint8Array> = {}): Uint8Array {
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
      .map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
        const ref = `${col(ci)}${ri + 1}`;
        if (c === null) return "";
        if (typeof c === "number") return `<c r="${ref}"><v>${c}</v></c>`;
        if (typeof c === "boolean") return `<c r="${ref}" t="b"><v>${c ? 1 : 0}</v></c>`;
        return `<c r="${ref}" t="s"><v>${si(c)}</v></c>`;
      }).join("")}</row>`)
      .join("");
    files[`xl/worksheets/sheet${k + 1}.xml`] = strToU8(`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`);
  });
  files["xl/workbook.xml"] = strToU8(`<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, k) => `<sheet name="${esc(s.name)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join("")}</sheets></workbook>`);
  files["xl/_rels/workbook.xml.rels"] = strToU8(`<?xml version="1.0"?><Relationships>${sheets.map((_, k) => `<Relationship Id="rId${k + 1}" Type="worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join("")}</Relationships>`);
  files["xl/sharedStrings.xml"] = strToU8(`<?xml version="1.0"?><sst>${shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`);
  files["[Content_Types].xml"] = strToU8("<Types/>");
  return zipSync({ ...files, ...extra });
}

describe("readXlsx", () => {
  it("reads every sheet by name with strings, numbers, booleans and gaps in place", () => {
    const bytes = makeXlsx([
      { name: "همه محصولات", rows: [["شناسه", "نام", "قیمت (تومان)"], [1, "چای & قهوه <ویژه>", 125000], [2, null, true]] },
      { name: "دوم", rows: [["x"]] },
    ]);
    const sheets = readXlsx(bytes);
    expect(sheets.map((s) => s.name)).toEqual(["همه محصولات", "دوم"]);
    expect(sheets[0]!.rows).toEqual([["شناسه", "نام", "قیمت (تومان)"], [1, "چای & قهوه <ویژه>", 125000], [2, null, true]]);
  });

  it("rich text runs, inline strings and cached formula strings are read; phonetic runs are not", () => {
    const sheet = `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>درون‌خطی</t></is></c><c r="D1" t="str"><f>A1</f><v>محاسبه</v></c></row></sheetData></worksheet>`;
    const bytes = zipSync({
      "xl/workbook.xml": strToU8(`<workbook><sheets><sheet name="S" r:id="rId1"/></sheets></workbook>`),
      "xl/_rels/workbook.xml.rels": strToU8(`<Relationships><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/></Relationships>`),
      "xl/sharedStrings.xml": strToU8(`<sst><si><r><t>قهوه </t></r><r><t>ترک</t></r><rPh><t>x</t></rPh></si></sst>`),
      "xl/worksheets/sheet1.xml": strToU8(sheet),
    });
    expect(readXlsx(bytes)[0]!.rows).toEqual([["قهوه ترک", null, "درون‌خطی", "محاسبه"]]);
  });

  it("refuses what is not a workbook, with a Persian message", () => {
    expect(() => readXlsx(strToU8("name,price\nچای,1000"))).toThrow(XlsxError);
    expect(() => readXlsx(zipSync({ "a.txt": strToU8("x") }))).toThrow(/xlsx/);
    expect(() => readXlsx(new Uint8Array(11 * 1024 * 1024).fill(0x50))).toThrow(/۱۰ مگابایت/);
  });

  it("a zip bomb is stopped by the unzipped-size limit before it is inflated", () => {
    const huge = new Uint8Array(70 * 1024 * 1024); // compresses to almost nothing
    const bytes = zipSync({ "xl/workbook.xml": strToU8("<workbook/>"), "xl/worksheets/sheet1.xml": huge }, { level: 9 });
    expect(bytes.byteLength).toBeLessThan(1024 * 1024);
    expect(() => readXlsx(bytes)).toThrow(/بیش از حد بزرگ/);
  });

  it("helpers: cell references and XML entities", () => {
    expect([columnIndex("A1"), columnIndex("Z9"), columnIndex("AA10"), columnIndex("AD2"), columnIndex("1A")]).toEqual([0, 25, 26, 29, null]);
    expect(decodeXml("&lt;&amp;&#1587;&#x633;&quot;")).toBe('<&سس"');
  });
});
