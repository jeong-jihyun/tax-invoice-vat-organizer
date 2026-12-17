"use client";
import { useStore } from "@/lib/store";
import TxItem from "@/components/TxItem";

export default function Review() {
  const { periodTx } = useStore();
  const pending = periodTx.filter((t) => t.status === "검토 필요");
  const dup = pending.filter((t) => t.flags?.includes("중복 의심"));
  const wait = pending.filter((t) => t.flags?.includes("자료 대기"));
  const rest = pending.filter((t) => !t.flags?.length);

  const Group = ({ title, rows }: { title: string; rows: typeof pending }) =>
    rows.length ? (<><h2>{title} <span className="sub">{rows.length}건</span></h2><div className="card flush">{rows.map((t) => <TxItem key={t.id} t={t} showReason />)}</div></>) : null;

  return (
    <>
      <h1>검토함</h1>
      <p className="sub">확인이 필요한 항목을 먼저 처리해요. 거래를 눌러 분류를 정하고 확정하세요.</p>
      <div className="metrics">
        <div className="metric"><b className="num">{pending.length}</b><span>미검토</span></div>
        <div className="metric"><b className="num">{dup.length}</b><span>중복 의심</span></div>
        <div className="metric"><b className="num">{wait.length}</b><span>자료 대기</span></div>
      </div>
      {pending.length ? (
        <div className="grid2">
          <div><Group title="중복 의심" rows={dup} /><Group title="자료 대기" rows={wait} /></div>
          <div><Group title="분류 확인 필요" rows={rest} /></div>
        </div>
      ) : (
        <div className="card"><div className="empty">모든 거래를 확인했어요.</div></div>
      )}
      <div className="notice">중복·누락·분류 오류를 자동으로 찾는 규칙은 4단계에서 추가됩니다.</div>
    </>
  );
}
