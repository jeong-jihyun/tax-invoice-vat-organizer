import type { Transaction } from "./types";

const isInvoice = (t: Transaction) => t.docType === "전자세금계산서" || t.docType === "종이세금계산서";
const amt = (t: Transaction) => t.supply + t.vat;
const name = (s: string) => s.replace(/\s|\(.*?\)|㈜|주식회사/g, "").toLowerCase();

/** 이미 등록된 것과 똑같은 거래인지 (같은 파일을 두 번 불러온 경우 등) */
export function sameTx(a: Pick<Transaction, "date" | "kind" | "docType" | "partner" | "supply" | "vat">, b: Transaction) {
  return a.date === b.date && a.kind === b.kind && a.docType === b.docType && a.supply + a.vat === amt(b) && name(a.partner) === name(b.partner);
}

/**
 * 새로 들어온 거래(newIds)를 기준으로 중복 의심을 표시한다.
 * - 같은 날·같은 금액의 매입이 세금계산서와 카드/현금영수증으로 둘 다 있으면 → 이중 공제 우려
 * - 같은 날·같은 금액·같은 거래처가 다른 증빙으로 두 번 있으면 → 중복 입력 우려
 * 이미 '확정'한 거래에는 표시하지 않는다.
 */
export function markDuplicates(all: Transaction[], newIds: Set<string>): Transaction[] {
  const flag = new Set<string>();
  const reason = new Map<string, string>();
  for (const n of all) {
    if (!newIds.has(n.id)) continue;
    for (const o of all) {
      if (o.id === n.id || o.kind !== n.kind || o.date !== n.date || amt(o) !== amt(n)) continue;
      const cross = n.kind === "매입" && isInvoice(o) !== isInvoice(n);
      const samePartner = name(o.partner) === name(n.partner);
      if (!cross && !samePartner) continue;
      // 카드·영수증 쪽에 표시(세금계산서가 원칙 증빙). 그 거래가 확정이면 새 거래에 표시
      let target = cross ? (isInvoice(n) ? o : n) : n;
      if (target.status === "확정") target = target === o ? n : o;
      if (target.status === "확정") continue;
      flag.add(target.id);
      reason.set(target.id, cross
        ? "같은 날 같은 금액의 세금계산서와 카드·현금영수증이 함께 있어요. 한 거래라면 한쪽만 공제해야 해요."
        : "같은 날·같은 거래처·같은 금액의 거래가 이미 있어요. 두 번 입력됐는지 확인해 주세요.");
    }
  }
  if (!flag.size) return all;
  return all.map((t) =>
    flag.has(t.id) && !t.flags?.includes("중복 의심")
      ? { ...t, flags: [...(t.flags ?? []), "중복 의심"], reason: reason.get(t.id)! }
      : t
  );
}
