"use client";
import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Circle, FileSpreadsheet, Mail, Printer } from "lucide-react";
import { useStore } from "@/lib/store";
import { periodLabel, won } from "@/lib/format";
import { summarize } from "@/lib/summary";
import { downloadXlsx } from "@/lib/exportXlsx";
import SummaryTable from "@/components/SummaryTable";

const MANUAL = ["홈택스 전자세금계산서 건수·금액과 대조", "카드·현금영수증 매출 합계를 카드사·홈택스와 대조", "불공제 후보 사유를 모두 읽어 봄", "세무사(또는 본인 신고)에게 넘길 자료 정리"];

export default function Filing() {
  const { data, periodTx, update, toast } = useStore();
  const s = summarize(periodTx);
  const [busy, setBusy] = useState(false);
  const auto = [
    { label: "검토 필요 거래 0건", ok: s.counts.pending === 0, href: "/review", now: `${s.counts.pending}건 남음` },
    { label: "중복 의심 0건", ok: s.counts.dup === 0, href: "/review", now: `${s.counts.dup}건` },
    { label: "자료 대기(증빙 없음) 0건", ok: s.counts.wait === 0, href: "/review", now: `${s.counts.wait}건` },
  ];
  const doneCount = auto.filter((a) => a.ok).length + MANUAL.filter((m) => data.checklist[m]).length;

  return (
    <>
      <p className="eyebrow">{periodLabel(data.period)}</p>
      <h1>신고 준비</h1>
      <p className="sub">확정한 거래만 신고서 항목 순서로 모았어요. 실제 신고서·납부세액이 아닌 참고 자료예요.</p>
      <div className="grid2 wide-left">
        <div>
          <div className="hero" style={{ marginTop: 18 }}>
            <p className="eyebrow">확정 거래 기준 단순 차액</p>
            <div className="amount num">{won(s.diff)}</div>
            <p className="caption">매출세액 {won(s.salesVat)} − 공제 매입세액 {won(s.buyVat)} · 검토 필요 {s.counts.pending}건은 빠져 있어요</p>
          </div>
          <h2>항목별 집계</h2>
          <SummaryTable s={s} />
        </div>
        <div>
          <h2>체크리스트 <span className="sub" style={{ display: "inline" }}>{doneCount}/{auto.length + MANUAL.length}</span></h2>
          <div className="card">
            {auto.map((a) => (
              <Link key={a.label} href={a.href} className="check">
                {a.ok ? <CheckCircle2 size={20} color="var(--green)" /> : <Circle size={20} color="#b9c6cf" />}
                <span style={{ flex: 1 }}>{a.label}</span>
                {!a.ok && <span className="pill">{a.now}</span>}
              </Link>
            ))}
            {MANUAL.map((c) => (
              <label key={c} className="check">
                <input type="checkbox" checked={!!data.checklist[c]} onChange={(e) => update((d) => ({ ...d, checklist: { ...d.checklist, [c]: e.target.checked } }))} />
                {c}
              </label>
            ))}
          </div>
          <h2>세무사에게 전달할 자료</h2>
          <div className="card">
            <p className="sub">요약·전체 거래·검토 필요 거래를 담아요. 분류 사유와 메모도 함께 들어가요.</p>
            <button className="btn green" disabled={busy || !periodTx.length} onClick={async () => {
              setBusy(true);
              try { await downloadXlsx(data, periodTx, s); toast("엑셀 파일을 내려받았어요."); }
              catch { toast("엑셀 파일을 만들지 못했어요. 다시 시도해 주세요."); }
              finally { setBusy(false); }
            }}><FileSpreadsheet size={18} /> {busy ? "만드는 중…" : "엑셀로 내려받기"}</button>
            <Link href="/filing/print" className="btn secondary"><Printer size={18} /> PDF·인쇄용 보기</Link>
            <Link href="/mail?kind=accountant" className="btn secondary"><Mail size={18} /> 세무사에게 AI 메일 쓰기</Link>
            {s.counts.pending > 0 && <p className="sub" style={{ marginTop: 10, color: "var(--amber)" }}>검토 필요 {s.counts.pending}건이 남아 있어요. 그대로 보내면 집계에서 빠진 채로 전달돼요.</p>}
          </div>
          <div className="notice">신고·납부는 홈택스 등 공식 채널에서 직접 진행해 주세요. 신용카드 매출 세액공제, 의제매입세액, 예정고지 세액, 가산세 등은 반영하지 않았어요.</div>
        </div>
      </div>
    </>
  );
}
