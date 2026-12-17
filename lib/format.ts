import type { Period, Transaction } from "./types";

export const won = (n: number) => "₩" + Math.round(n).toLocaleString("ko-KR");
export const dot = (d: string) => d.replaceAll("-", ".");
export const total = (t: Transaction) => t.supply + t.vat;

export const periodLabel = (p: Period) => `${p.year}년 ${p.half}기`;
export const periodRange = (p: Period) =>
  p.half === 1 ? [`${p.year}-01-01`, `${p.year}-06-30`] : [`${p.year}-07-01`, `${p.year}-12-31`];
export const inPeriod = (t: Transaction, p: Period) => {
  const [s, e] = periodRange(p);
  return t.date >= s && t.date <= e;
};
