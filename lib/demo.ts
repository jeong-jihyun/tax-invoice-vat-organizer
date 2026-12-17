import type { AppData, Transaction } from "./types";
import { applyRules } from "./rules";

const now = Date.now();
const t = (p: Omit<Transaction, "createdAt" | "updatedAt" | "memo"> & { memo?: string }): Transaction => ({
  memo: "",
  createdAt: now,
  updatedAt: now,
  ...p,
});

/** 가상 예시 데이터 — 실제 거래·세무 판단이 아님 */
export function demoData(): AppData {
  const d: AppData = {
    version: 1,
    isDemo: true,
    business: { name: "가상상점(예시)", bizNo: "000-00-00000", taxType: "일반과세자", industry: "소매업" },
    period: { year: 2026, half: 2 },
    checklist: {},
    transactions: [
      t({ id: "d1", date: "2026-11-12", kind: "매입", docType: "카드", partner: "가상마트", item: "생활용품", supply: 72727, vat: 7273, status: "검토 필요", category: "불공제 후보", reason: "품목에 생활용품이 포함되어 있어 사업 관련 여부 확인이 필요합니다." }),
      t({ id: "d2", date: "2026-11-08", kind: "매입", docType: "전자세금계산서", partner: "가상문구", item: "사무용품", supply: 120000, vat: 12000, status: "확정", category: "공제 후보", reason: "사무용품 구매 세금계산서로 공제 후보입니다." }),
      t({ id: "d3", date: "2026-11-05", kind: "매출", docType: "전자세금계산서", partner: "한결상사(가상)", item: "상품 매출", supply: 2000000, vat: 200000, status: "확정", category: "과세 매출", reason: "매출 세금계산서 발급 건입니다." }),
      t({ id: "d4", date: "2026-11-02", kind: "매입", docType: "카드", partner: "가상주유소", item: "차량 유지비", supply: 40909, vat: 4091, status: "검토 필요", category: "불공제 후보", reason: "비영업용 소형승용차 관련이면 불공제입니다. 차량 종류를 확인해 주세요." }),
      t({ id: "d5", date: "2026-10-28", kind: "매입", docType: "카드", partner: "가상호텔", item: "숙박", supply: 190909, vat: 19091, status: "검토 필요", category: "공제 후보", reason: "출장 목적과 관련 증빙을 확인해야 합니다." }),
      t({ id: "d6", date: "2026-10-21", kind: "매입", docType: "전자세금계산서", partner: "가상통신", item: "통신비", supply: 60000, vat: 6000, status: "확정", category: "공제 후보", reason: "통신비 세금계산서입니다." }),
      t({ id: "d7", date: "2026-10-21", kind: "매입", docType: "카드", partner: "가상통신", item: "통신비", supply: 60000, vat: 6000, status: "검토 필요", category: "공제 후보", reason: "같은 날 같은 금액의 세금계산서가 있어 이중 공제가 될 수 있습니다.", flags: ["중복 의심"] }),
      t({ id: "d8", date: "2026-09-15", kind: "매입", docType: "카드", partner: "가상한식당", item: "거래처 식사", supply: 136364, vat: 13636, status: "검토 필요", category: "불공제 후보", reason: "거래처 접대 목적이면 접대비로 매입세액 불공제입니다." }),
      t({ id: "d9", date: "2026-08-30", kind: "매출", docType: "카드", partner: "카드 매출(가상)", item: "8월 카드 매출", supply: 3500000, vat: 350000, status: "확정", category: "과세 매출", reason: "카드 매출 합계입니다." }),
      t({ id: "d10", date: "2026-07-18", kind: "매입", docType: "기타", partner: "가상인테리어", item: "매장 수리", supply: 900000, vat: 90000, status: "검토 필요", category: "공제 후보", reason: "세금계산서 등 적격 증빙이 아직 없습니다. 증빙을 받아 주세요.", flags: ["자료 대기"] }),
    ],
  };
  d.transactions = d.transactions.map((t) => applyRules(t, { vehicle: "미선택", memory: {} }));
  return d;
}
