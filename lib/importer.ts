"use client";
/** 엑셀(xlsx)·CSV·홈택스 xls(HTML 표) 파일을 읽어 거래 후보로 바꾼다. 파일은 기기 안에서만 읽음. */

export type Field = "date" | "partner" | "bizNo" | "item" | "total" | "supply" | "vat";
export type Mapping = Record<Field, number>; // -1 = 사용 안 함

export const FIELD_LABEL: Record<Field, string> = {
  date: "거래일", partner: "거래처", bizNo: "사업자번호", item: "품목·내용", total: "합계 금액", supply: "공급가액", vat: "세액",
};

const KEYS: Record<Field, string[]> = {
  date: ["작성일자", "거래일자", "이용일자", "승인일자", "매출일자", "발행일자", "거래일시", "이용일시", "승인일시", "이용일", "거래일", "일자", "날짜"],
  partner: ["가맹점명", "이용가맹점", "가맹점", "상호", "거래처명", "거래처", "업체명", "사용처"],
  bizNo: ["사업자등록번호", "가맹점사업자번호", "사업자번호", "등록번호"],
  item: ["품목명", "품목", "적요", "내용", "업종", "용도"],
  total: ["합계금액", "이용금액", "승인금액", "결제금액", "거래금액", "총금액", "합계", "금액"],
  supply: ["공급가액", "공급금액"],
  vat: ["세액", "부가세", "부가가치세"],
};

const norm = (s: unknown) => String(s ?? "").replace(/\s|\n/g, "");

/* ---------- 파일 읽기 ---------- */
function decode(buf: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("euc-kr").decode(buf); // 국내 카드사 CSV는 EUC-KR이 많음
  }
}

function parseCsv(text: string): string[][] {
  const delim = (text.split("\n")[0].match(/\t/g)?.length ?? 0) > (text.split("\n")[0].match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim()));
}

function parseHtmlTable(text: string): string[][] {
  const doc = new DOMParser().parseFromString(text, "text/html");
  const tables = [...doc.querySelectorAll("table")];
  const t = tables.sort((a, b) => b.rows.length - a.rows.length)[0];
  if (!t) return [];
  return [...t.rows].map((r) => [...r.cells].flatMap((c) => Array(Math.max(1, c.colSpan)).fill((c.textContent || "").trim())));
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets.find((w) => w.rowCount > 1) ?? wb.worksheets[0];
  if (!ws) return [];
  const out: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row) => {
    const cells: string[] = [];
    for (let i = 1; i <= ws.columnCount; i++) {
      const v = row.getCell(i).value as unknown;
      let s = "";
      if (v instanceof Date) s = ymd(new Date(v.getTime() + v.getTimezoneOffset() * 60000));
      else if (v && typeof v === "object") {
        const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
        s = o.richText ? o.richText.map((r) => r.text).join("") : String(o.result ?? o.text ?? "");
      } else s = String(v ?? "");
      cells.push(s.trim());
    }
    out.push(cells);
  });
  return out;
}

export async function readTable(file: File): Promise<string[][]> {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 8));
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  const isOle = head[0] === 0xd0 && head[1] === 0xcf;
  if (isZip) return parseXlsx(buf);
  if (isOle) throw new Error("예전 엑셀 형식(.xls)이에요. 엑셀에서 열어 '다른 이름으로 저장 → Excel 통합 문서(.xlsx)'로 저장한 뒤 다시 넣어 주세요.");
  const text = decode(buf);
  if (/^\s*</.test(text) && /<table/i.test(text)) return parseHtmlTable(text); // 홈택스 xls(HTML 표)
  return parseCsv(text);
}

/* ---------- 머리글 찾기·칸 자동 연결 ---------- */
export function findHeader(rows: string[][]): number {
  let best = -1, score = 0;
  rows.slice(0, 25).forEach((r, i) => {
    const s = r.filter((c) => Object.values(KEYS).some((ks) => ks.some((k) => norm(c).includes(k)))).length;
    if (s > score) { score = s; best = i; }
  });
  return score >= 2 ? best : -1;
}

export function autoMap(header: string[], kind: "매입" | "매출"): Mapping {
  const h = header.map(norm);
  const used = new Set<number>();
  const pick = (f: Field): number => {
    const hits: number[] = [];
    for (const k of KEYS[f]) {
      h.forEach((c, i) => { if (c === k && !used.has(i)) hits.push(i); });
      if (hits.length) break;
    }
    if (!hits.length)
      for (const k of KEYS[f]) {
        h.forEach((c, i) => { if (c.includes(k) && !c.startsWith("품목") && !used.has(i)) hits.push(i); });
        if (hits.length) break;
      }
    if (!hits.length) return -1;
    // 홈택스 세금계산서: 상호·사업자번호가 공급자/공급받는자 두 번 나옴 → 매출이면 두 번째(상대방)
    const i = (f === "partner" || f === "bizNo") && kind === "매출" && hits.length > 1 ? hits[1] : hits[0];
    used.add(i);
    return i;
  };
  const m = {} as Mapping;
  (["supply", "vat", "date", "bizNo", "partner", "item", "total"] as Field[]).forEach((f) => (m[f] = pick(f)));
  return m;
}

/* ---------- 값 바꾸기 ---------- */
export function toDate(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  if (/^\d{5}(\.\d+)?$/.test(t)) { // 엑셀 날짜 일련번호
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  let m = t.match(/(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})/); // 26.11.05
  if (m) return `20${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return null;
}
export function toAmount(s: string): number | null {
  const t = s.replace(/[,₩원\s]/g, "");
  if (!t) return null;
  const neg = /^\(.*\)$/.test(t) || t.startsWith("-");
  const n = Number(t.replace(/[()\-]/g, ""));
  return Number.isFinite(n) ? Math.round(neg ? -n : n) : null;
}

export interface ImportRow { date: string; partner: string; bizNo?: string; item: string; supply: number; vat: number; }

export function convert(rows: string[][], headerIdx: number, m: Mapping): { ok: ImportRow[]; bad: number } {
  const ok: ImportRow[] = [];
  let bad = 0;
  for (const r of rows.slice(headerIdx + 1)) {
    if (!r.some((c) => c)) continue;
    const get = (f: Field) => (m[f] >= 0 ? r[m[f]] ?? "" : "");
    if (/합계|소계|총계/.test(get("date") + get("partner")) && !toDate(get("date"))) continue;
    const date = toDate(get("date"));
    let supply = toAmount(get("supply"));
    let vat = toAmount(get("vat"));
    const totalAmt = toAmount(get("total"));
    if (supply == null && totalAmt != null) {
      if (vat != null) supply = totalAmt - vat;
      else { supply = Math.round(totalAmt / 1.1); vat = totalAmt - supply; }
    }
    if (vat == null && supply != null) vat = totalAmt != null ? totalAmt - supply : Math.round(supply * 0.1);
    if (!date || supply == null || vat == null || (supply === 0 && vat === 0)) { bad++; continue; }
    const biz = get("bizNo").replace(/\D/g, "");
    ok.push({
      date,
      partner: get("partner") || "(거래처 없음)",
      bizNo: biz.length === 10 ? `${biz.slice(0, 3)}-${biz.slice(3, 5)}-${biz.slice(5)}` : undefined,
      item: get("item") || "-",
      supply,
      vat,
    });
  }
  return { ok, bad };
}

/** 사용자가 연습해 볼 수 있는 CSV 양식 */
export function sampleCsv() {
  return "\uFEFF거래일,거래처,사업자등록번호,품목,합계금액\n2026-12-01,가상문구,123-45-67890,복사용지,55000\n2026-12-03,가상주유소,,차량 주유,88000\n2026-12-05,가상식당,,점심 식사,33000\n";
}
