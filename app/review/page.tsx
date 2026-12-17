"use client";
import { RefreshCw } from "lucide-react";
import { useStore } from "@/lib/store";
import { periodLabel } from "@/lib/format";
import type { Transaction } from "@/lib/types";
import TxItem from "@/components/TxItem";

const OK_RULES = new Set(["기본", "거래처 기억", "과세 매출", "업무 차량(공제 가능 차종)"]);

export default function Review() {
  const { data, periodTx, rerunRules, updateTx, remember, toast } = useStore();
  const pending = periodTx.filter((t) => t.status === "검토 필요");
  const dup = pending.filter((t) => t.flags?.includes("중복 의심"));
  const wait = pending.filter((t) => !t.flags?.includes("중복 의심") && t.flags?.includes("자료 대기"));
  const rest = pending.filter((t) => !t.flags?.length);
  const nonDed = rest.filter((t) => t.category === "불공제 후보");
  const check = rest.filter((t) => t.category !== "불공제 후보" && !OK_RULES.has(t.rule ?? ""));
  const ok = rest.filter((t) => t.category !== "불공제 후보" && OK_RULES.has(t.rule ?? ""));

  const confirmAll = (rows: Transaction[]) => {
    if (!confirm(`${rows.length}건을 지금 분류 그대로 확정할까요? 확정한 매입 거래처는 다음부터 같은 분류로 제안해요.`)) return;
    rows.forEach((t) => { updateTx(t.id, { status: "확정", flags: [] }); if (t.kind === "매입") remember(t.partner, t.category); });
    toast(`${rows.length}건을 확정했어요.`);
  };

  const Group = ({ title, desc, rows, bulk }: { title: string; desc: string; rows: Transaction[]; bulk?: boolean }) =>
    rows.length ? (
      <section>
        <div className="section-head">
          <h2>{title} <span className="sub" style={{ display: "inline" }}>{rows.length}건</span></h2>
          {bulk && <button className="text-btn" onClick={() => confirmAll(rows)}>모두 확정</button>}
        </div>
        <p className="sub" style={{ marginTop: 2 }}>{desc}</p>
        <div className="card flush">{rows.map((t) => <TxItem key={t.id} t={t} showReason />)}</div>
      </section>
    ) : null;

  return (
    <>
      <div className="head-row">
        <div>
          <p className="eyebrow">{periodLabel(data.period)}</p>
          <h1>검토함</h1>
        </div>
        <button className="btn-sm" onClick={() => { const n = rerunRules(); toast(n ? `${n}건의 분류 후보·사유가 바뀌었어요.` : "바뀐 분류가 없어요."); }}>
          <RefreshCw size={15} /> 다시 검사
        </button>
      </div>
      <p className="sub">확인이 필요한 순서대로 모았어요. 거래를 눌러 분류를 정하고 확정하세요. 확정한 거래는 다시 검사해도 바뀌지 않아요.</p>
      <div className="metrics">
        <div className="metric"><b className="num">{pending.length}</b><span>미검토</span></div>
        <div className="metric"><b className="num">{dup.length + wait.length}</b><span>중복·자료 대기</span></div>
        <div className="metric"><b className="num">{nonDed.length}</b><span>불공제 후보</span></div>
      </div>
      {pending.length ? (
        <div className="grid2">
          <div>
            <Group title="중복 의심" desc="같은 거래가 두 번 들어왔을 수 있어요. 한쪽만 공제해야 해요." rows={dup} />
            <Group title="자료 대기" desc="적격 증빙이 없어요. 세금계산서·카드 영수증을 받아 붙여 주세요." rows={wait} />
            <Group title="불공제 후보" desc="법에서 공제를 막는 지출로 보여요. 사유를 읽고 맞으면 확정하세요." rows={nonDed} />
          </div>
          <div>
            <Group title="목적 확인 필요" desc="공제 여부가 사용 목적에 따라 달라지는 거래예요." rows={check} />
            <Group title="문제 없어 보임" desc="자동 규칙에 걸린 것이 없어요. 증빙만 맞으면 그대로 확정해도 돼요." rows={ok} bulk />
          </div>
        </div>
      ) : (
        <div className="card"><div className="empty">모든 거래를 확인했어요.</div></div>
      )}
      <div className="notice">자동 분류는 부가가치세법의 불공제 기준(기업업무추진비, 비영업용 소형승용차, 카드 공제 제외 업종, 면세 등)을 바탕으로 한 참고 후보예요. 최종 판단은 증빙과 거래 목적을 보고 직접 해 주세요.</div>
    </>
  );
}
