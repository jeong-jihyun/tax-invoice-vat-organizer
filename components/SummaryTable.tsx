"use client";
import type { Line, Summary } from "@/lib/summary";
import { won } from "@/lib/format";

function Rows({ lines }: { lines: Line[] }) {
  return (
    <>
      {lines.map((l) => (
        <tr key={l.key}>
          <td>{l.label}{l.note && <small> · {l.note}</small>}</td>
          <td className="r num">{l.count}</td>
          <td className="r num">{won(l.supply)}</td>
          <td className="r num">{won(l.vat)}</td>
        </tr>
      ))}
    </>
  );
}

export default function SummaryTable({ s }: { s: Summary }) {
  return (
    <div className="table-wrap sum-table">
      <table>
        <thead><tr><th>항목</th><th className="r">건수</th><th className="r">공급가액</th><th className="r">세액</th></tr></thead>
        <tbody>
          <tr className="group"><td colSpan={4}>매출</td></tr>
          <Rows lines={s.sales} />
          <tr className="sum-total"><td>매출세액 합계</td><td /><td /><td className="r num">{won(s.salesVat)}</td></tr>
          <tr className="group"><td colSpan={4}>매입</td></tr>
          <Rows lines={s.purchases} />
          <tr className="sum-total"><td>공제 매입세액 (세금계산서 + 카드 − 불공제)</td><td /><td /><td className="r num">{won(s.buyVat)}</td></tr>
          <tr className="grand"><td>단순 차액 (참고)</td><td /><td /><td className="r num">{won(s.diff)}</td></tr>
          <tr className="group"><td colSpan={4}>참고 (신고서에 넣지 않음)</td></tr>
          <Rows lines={[s.exempt, ...s.excluded, s.pending]} />
        </tbody>
      </table>
    </div>
  );
}
