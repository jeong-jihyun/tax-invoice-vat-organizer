"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { useStore } from "@/lib/store";
import { dot, periodLabel, periodRange, today, won } from "@/lib/format";
import { summarize } from "@/lib/summary";
import SummaryTable from "@/components/SummaryTable";

export default function PrintView() {
  const router = useRouter();
  const { data, periodTx } = useStore();
  const s = summarize(periodTx);
  const [from, to] = periodRange(data.period);
  const rows = [...periodTx].sort((a, b) => a.date.localeCompare(b.date));
  const pending = rows.filter((t) => t.status === "검토 필요");

  return (
    <div className="print-doc">
      <div className="no-print head-row" style={{ marginBottom: 16 }}>
        <button className="text-btn" onClick={() => router.back()}><ArrowLeft size={16} /> 신고 준비</button>
        <button className="btn-sm" onClick={() => window.print()}><Printer size={16} /> PDF 저장·인쇄</button>
      </div>
      <p className="no-print sub" style={{ marginBottom: 16 }}>인쇄 창에서 &lsquo;PDF로 저장&rsquo;을 고르면 PDF 파일이 돼요.</p>

      <header className="print-head">
        <h1>부가가치세 신고 준비 자료</h1>
        <p>{data.business.name} · {data.business.bizNo} · {data.business.taxType}</p>
        <p>{periodLabel(data.period)} ({dot(from)} ~ {dot(to)}) · 작성일 {dot(today())} · 부가세서랍</p>
      </header>
      <p className="print-warn">확정 거래만 집계한 참고 자료입니다. 실제 신고서·납부세액이 아니며 공제·감면·가산세는 반영하지 않았습니다.</p>

      <h2>1. 항목별 집계</h2>
      <SummaryTable s={s} />

      {pending.length > 0 && (
        <>
          <h2>2. 검토가 필요한 거래 ({pending.length}건)</h2>
          <div className="table-wrap"><table>
            <thead><tr><th>거래일</th><th>거래처</th><th>증빙</th><th className="r">세액</th><th>확인할 점</th></tr></thead>
            <tbody>{pending.map((t) => (
              <tr key={t.id}><td className="num">{dot(t.date)}</td><td>{t.partner}</td><td>{t.docType}</td><td className="r num">{won(t.vat)}</td><td className="wrap">{t.flags?.length ? `[${t.flags.join(", ")}] ` : ""}{t.reason}</td></tr>
            ))}</tbody>
          </table></div>
        </>
      )}

      <h2>{pending.length ? 3 : 2}. 전체 거래 ({rows.length}건)</h2>
      <div className="table-wrap"><table>
        <thead><tr><th>거래일</th><th>구분</th><th>증빙</th><th>거래처</th><th>품목</th><th className="r">공급가액</th><th className="r">세액</th><th>분류</th><th>상태</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id}><td className="num">{dot(t.date)}</td><td>{t.kind}</td><td>{t.docType}</td><td>{t.partner}</td><td>{t.item}</td><td className="r num">{won(t.supply)}</td><td className="r num">{won(t.vat)}</td><td>{t.category}</td><td>{t.status}</td></tr>
        ))}</tbody>
      </table></div>
    </div>
  );
}
