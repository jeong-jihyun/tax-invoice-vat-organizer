"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { periodLabel } from "@/lib/format";
import TxItem from "@/components/TxItem";

const FILTERS = ["전체", "검토 필요", "확정", "매출", "매입", "중복 의심"] as const;

export default function Transactions() {
  const { data, periodTx } = useStore();
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof FILTERS)[number]>("전체");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return periodTx.filter((t) => {
      const okF = f === "전체" || t.status === f || t.kind === f || (f === "중복 의심" && t.flags?.includes("중복 의심"));
      const okQ = !s || (t.partner + t.item + t.docType + (t.memo || "")).toLowerCase().includes(s);
      return okF && okQ;
    });
  }, [periodTx, q, f]);

  return (
    <>
      <p className="eyebrow">{periodLabel(data.period)}</p>
      <h1>거래 내역</h1>
      <p className="sub">증빙별 거래를 확인하고 상태를 관리해요.</p>
      <div style={{ marginTop: 16 }}>
        <input className="search" placeholder="거래처·품목·메모 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="거래 검색" />
      </div>
      <div className="filters" role="group" aria-label="거래 필터">
        {FILTERS.map((x) => (
          <button key={x} className={"filter" + (f === x ? " active" : "")} aria-pressed={f === x} onClick={() => setF(x)}>{x}</button>
        ))}
      </div>
      <p className="sub" style={{ marginTop: 10 }}>{rows.length}건</p>
      <div className="card flush">
        {rows.length ? rows.map((t) => <TxItem key={t.id} t={t} />) : <div className="empty">조건에 맞는 거래가 없습니다.</div>}
      </div>
      <Link href="/upload" className="btn secondary"><Plus size={18} /> 자료 추가하기</Link>
    </>
  );
}
