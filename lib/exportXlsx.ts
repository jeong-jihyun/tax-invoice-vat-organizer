"use client";
/** 세무사 전달용 엑셀 (요약 · 전체 거래 · 검토 필요) — 브라우저에서 만들어 바로 내려받음 */
import type { AppData, Transaction } from "./types";
import { periodLabel, periodRange } from "./format";
import type { Summary } from "./summary";

const COLS = [
  { header: "거래일", key: "date", width: 12 },
  { header: "구분", key: "kind", width: 7 },
  { header: "증빙", key: "docType", width: 14 },
  { header: "거래처", key: "partner", width: 22 },
  { header: "사업자번호", key: "bizNo", width: 14 },
  { header: "품목·내용", key: "item", width: 22 },
  { header: "공급가액", key: "supply", width: 13 },
  { header: "세액", key: "vat", width: 11 },
  { header: "합계", key: "total", width: 13 },
  { header: "분류", key: "category", width: 12 },
  { header: "검토 상태", key: "status", width: 10 },
  { header: "적용 규칙", key: "rule", width: 20 },
  { header: "사유·근거", key: "reason", width: 50 },
  { header: "메모", key: "memo", width: 30 },
  { header: "첨부", key: "att", width: 8 },
];

export const xlsxName = (data: AppData) => `부가세서랍_${data.period.year}년${data.period.half}기_신고준비.xlsx`;

export async function buildXlsx(data: AppData, rows: Transaction[], s: Summary): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "부가세서랍";
  const navy = "FF102A43";
  const head = (ws: import("exceljs").Worksheet) => {
    const r = ws.getRow(1);
    r.font = { bold: true, color: { argb: "FFFFFFFF" } };
    r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: navy } };
    r.alignment = { vertical: "middle" };
    r.height = 22;
  };
  const [from, to] = periodRange(data.period);

  // 1) 요약
  const sum = wb.addWorksheet("요약");
  sum.columns = [{ width: 46 }, { width: 8 }, { width: 16 }, { width: 14 }, { width: 28 }];
  sum.addRow([`부가세서랍 신고 준비 자료 · ${periodLabel(data.period)} (${from} ~ ${to})`]).font = { bold: true, size: 14 };
  sum.addRow([`${data.business.name} · ${data.business.bizNo} · ${data.business.taxType} · ${data.business.industry}`]);
  sum.addRow(["확정 거래만 집계한 참고 자료입니다. 실제 신고서·납부세액이 아니며, 공제·감면·가산세는 반영하지 않았습니다."]).font = { italic: true, color: { argb: "FF8F5A12" } };
  sum.addRow([]);
  const block = (title: string, lines: Summary["sales"]) => {
    const h = sum.addRow([title, "건수", "공급가액", "세액", "비고"]);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: navy } };
    lines.forEach((l) => sum.addRow([l.label, l.count, l.supply, l.vat, l.note ?? ""]));
    sum.addRow([]);
  };
  block("매출", [...s.sales, s.exempt]);
  block("매입", s.purchases);
  block("신고서에 넣지 않는 매입(참고)", s.excluded);
  const t1 = sum.addRow(["매출세액 합계", "", "", s.salesVat]);
  const t2 = sum.addRow(["공제 매입세액(세금계산서+카드 − 불공제)", "", "", s.buyVat]);
  const t3 = sum.addRow(["단순 차액 (참고, 실제 납부세액 아님)", "", "", s.diff]);
  [t1, t2, t3].forEach((r) => (r.font = { bold: true }));
  sum.addRow([]);
  sum.addRow([`검토 필요(집계 제외) ${s.pending.count}건 · 세액 ${s.pending.vat.toLocaleString("ko-KR")}원`]).font = { bold: true, color: { argb: "FFB64B45" } };
  sum.eachRow((r) => r.eachCell((c, i) => { if (i >= 3 && i <= 4 && typeof c.value === "number") c.numFmt = "#,##0"; }));

  // 2) 전체 거래 / 3) 검토 필요
  const sheet = (name: string, list: Transaction[]) => {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = COLS;
    list.forEach((t) => ws.addRow({ ...t, bizNo: t.bizNo ?? "", total: t.supply + t.vat, rule: t.rule ?? "", att: t.attachments?.length ? `${t.attachments.length}개` : "" }));
    head(ws);
    ["supply", "vat", "total"].forEach((k) => (ws.getColumn(k).numFmt = "#,##0"));
    ws.getColumn("reason").alignment = { wrapText: true, vertical: "top" };
    ws.autoFilter = { from: "A1", to: { row: 1, column: COLS.length } };
  };
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  sheet("전체 거래", sorted);
  sheet("검토 필요", sorted.filter((t) => t.status === "검토 필요"));

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadXlsx(data: AppData, rows: Transaction[], s: Summary) {
  saveBlob(await buildXlsx(data, rows, s), xlsxName(data));
}
