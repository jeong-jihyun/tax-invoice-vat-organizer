/** 신고서 항목 흐름에 맞춘 참고용 집계 (확정 거래만). 실제 신고서·납부세액이 아님 */
import type { Transaction } from "./types";

export interface Line { key: string; label: string; note?: string; count: number; supply: number; vat: number }

const isInv = (t: Transaction) => t.docType === "전자세금계산서" || t.docType === "종이세금계산서";
const isCard = (t: Transaction) => t.docType === "카드" || t.docType === "현금영수증";
const line = (key: string, label: string, rows: Transaction[], note?: string): Line => ({
  key, label, note, count: rows.length,
  supply: rows.reduce((a, t) => a + t.supply, 0),
  vat: rows.reduce((a, t) => a + t.vat, 0),
});

export function summarize(all: Transaction[]) {
  const done = all.filter((t) => t.status === "확정");
  const sell = done.filter((t) => t.kind === "매출");
  const buy = done.filter((t) => t.kind === "매입");
  const taxable = sell.filter((t) => t.category === "과세 매출");
  const zero = sell.filter((t) => t.category === "영세율 매출");

  const sales = [
    line("s-inv", "과세 · 세금계산서 발급분", taxable.filter(isInv)),
    line("s-card", "과세 · 신용카드·현금영수증 발행분", taxable.filter(isCard)),
    line("s-etc", "과세 · 기타(정규영수증 외)", taxable.filter((t) => !isInv(t) && !isCard(t))),
    line("s-zero", "영세율", zero, "세액 0원"),
  ];
  const exempt = line("s-exempt", "면세 수입금액", sell.filter((t) => t.category === "면세"), "부가세 신고 대상 아님(참고)");

  const invAll = buy.filter(isInv);
  const purchases = [
    line("b-inv", "세금계산서 수취분", invAll, "불공제 포함 전체"),
    line("b-card", "신용카드·현금영수증 수령분(공제 후보)", buy.filter((t) => isCard(t) && t.category === "공제 후보")),
    line("b-non", "공제받지 못할 매입세액(세금계산서 중 불공제)", invAll.filter((t) => t.category === "불공제 후보"), "빼는 금액"),
  ];
  const excluded = [
    line("x-card", "카드·현금영수증 중 불공제(신고서에 넣지 않음)", buy.filter((t) => isCard(t) && t.category === "불공제 후보")),
    line("x-etc", "적격 증빙 없는 매입(공제 제외)", buy.filter((t) => !isInv(t) && !isCard(t))),
  ];

  const salesVat = sales.reduce((a, l) => a + l.vat, 0);
  const buyVat = purchases[0].vat + purchases[1].vat - purchases[2].vat;
  const pending = all.filter((t) => t.status === "검토 필요");
  return {
    sales, exempt, purchases, excluded,
    salesVat, buyVat, diff: salesVat - buyVat,
    pending: line("p", "검토 필요(집계 제외)", pending),
    counts: {
      pending: pending.length,
      dup: pending.filter((t) => t.flags?.includes("중복 의심")).length,
      wait: pending.filter((t) => t.flags?.includes("자료 대기")).length,
      noAttach: done.filter((t) => t.kind === "매입" && !t.attachments?.length && !isInv(t)).length,
      total: all.length,
    },
  };
}
export type Summary = ReturnType<typeof summarize>;
