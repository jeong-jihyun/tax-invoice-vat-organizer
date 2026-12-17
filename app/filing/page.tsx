"use client";
import { useStore } from "@/lib/store";
import { periodLabel, won } from "@/lib/format";

const CHECKS = ["증빙 누락 여부 확인", "중복 거래 확인", "공제·불공제 검토 완료", "카드·현금영수증 매출 합계 확인", "세무 전문가 검토 필요 항목 전달"];

export default function Filing() {
  const { data, periodTx, update } = useStore();
  const done = periodTx.filter((t) => t.status === "확정");
  const sum = (f: (t: (typeof done)[number]) => boolean) => done.filter(f).reduce((a, t) => a + t.vat, 0);
  const salesVat = sum((t) => t.kind === "매출" && t.category === "과세 매출");
  const buyVat = sum((t) => t.kind === "매입" && t.category === "공제 후보");
  const nonDed = sum((t) => t.kind === "매입" && t.category === "불공제 후보");
  const pending = periodTx.filter((t) => t.status === "검토 필요");
  const pendingVat = pending.reduce((a, t) => a + t.vat, 0);

  return (
    <>
      <h1>신고 준비</h1>
      <p className="sub">확정한 거래와 검토 대기 거래를 나눠 보여드려요.</p>
      <div className="grid2">
        <div>
          <div className="card">
            <p className="eyebrow">{periodLabel(data.period)} · 확정 거래 기준</p>
            <div className="total num" style={{ margin: "8px 0 2px" }}>{won(salesVat - buyVat)}</div>
            <p className="sub">매출세액 − 공제 후보 매입세액 (단순 차액, 실제 납부세액 아님)</p>
            <div className="kv"><span>매출세액(과세)</span><b className="num">{won(salesVat)}</b></div>
            <div className="kv"><span>매입세액(공제 후보)</span><b className="num">{won(buyVat)}</b></div>
            <div className="kv"><span>매입세액(불공제 후보)</span><b className="num">{won(nonDed)}</b></div>
          </div>
          <div className="card">
            <p className="eyebrow" style={{ color: "var(--amber)" }}>집계에서 빠진 미확정 거래</p>
            <div className="kv"><span>검토 필요</span><b className="num">{pending.length}건</b></div>
            <div className="kv"><span>세액 합계</span><b className="num">{won(pendingVat)}</b></div>
          </div>
        </div>
        <div>
          <h2>신고 준비 체크리스트</h2>
          <div className="card">
            {CHECKS.map((c) => (
              <label key={c} className="check">
                <input type="checkbox" checked={!!data.checklist[c]} onChange={(e) => update((d) => ({ ...d, checklist: { ...d.checklist, [c]: e.target.checked } }))} />
                {c}
              </label>
            ))}
          </div>
          <div className="notice">이 값은 확정 거래의 단순 차액이며 실제 납부세액이 아닙니다. 최종 세액은 공제·감면·가산세 등을 반영해 별도로 확인해야 합니다. 신고·납부는 홈택스 등 공식 채널에서 직접 진행해 주세요.</div>
        </div>
      </div>
    </>
  );
}
