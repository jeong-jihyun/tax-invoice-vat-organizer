"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { periodLabel, total, won } from "@/lib/format";
import TxItem from "@/components/TxItem";

const FILTERS = ["전체", "검토 필요", "확정", "매출", "매입", "중복 의심", "자료 대기"] as const;
const DOCS = ["모든 증빙", "전자세금계산서", "종이세금계산서", "카드", "현금영수증", "기타"];
const SORTS = { new: "최근 날짜순", old: "오래된 날짜순", big: "금액 큰 순", small: "금액 작은 순" } as const;

export default function Transactions() {
  const { data, periodTx } = useStore();
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof FILTERS)[number]>("전체");
  const [doc, setDoc] = useState("모든 증빙");
  const [sort, setSort] = useState<keyof typeof SORTS>("new");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const r = periodTx.filter((t) => {
      const okF = f === "전체" || t.status === f || t.kind === f || t.flags?.includes(f as "중복 의심");
      const okD = doc === "모든 증빙" || t.docType === doc;
      const okQ = !s || (t.partner + t.item + t.docType + (t.memo || "") + (t.bizNo || "")).toLowerCase().includes(s);
      return okF && okD && okQ;
    });
    return [...r].sort((a, b) =>
      sort === "new" ? b.date.localeCompare(a.date) : sort === "old" ? a.date.localeCompare(b.date) : sort === "big" ? total(b) - total(a) : total(a) - total(b)
    );
  }, [periodTx, q, f, doc, sort]);
  const sum = rows.reduce((a, t) => a + total(t), 0);

  return (
    <>
      <div className="head-row">
        <div>
          <p className="eyebrow">{periodLabel(data.period)}</p>
          <h1>거래 내역</h1>
        </div>
        <Link href="/transactions/new" className="btn-sm"><Plus size={16} /> 직접 입력</Link>
      </div>
      <p className="sub">증빙별 거래를 확인하고 상태를 관리해요.</p>
      <div style={{ marginTop: 16 }}>
        <input className="search" type="search" placeholder="거래처·품목·메모·사업자번호 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="거래 검색" />
      </div>
      <div className="filters" role="group" aria-label="상태 필터">
        {FILTERS.map((x) => (
          <button key={x} className={"filter" + (f === x ? " active" : "")} aria-pressed={f === x} onClick={() => setF(x)}>{x}</button>
        ))}
      </div>
      <div className="toolbar">
        <select className="field" aria-label="증빙 유형" value={doc} onChange={(e) => setDoc(e.target.value)}>
          {DOCS.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className="field" aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <p className="sub num" style={{ marginTop: 12 }}>{rows.length}건 · 합계 {won(sum)}</p>
      <div className="card flush">
        {rows.length ? rows.map((t) => <TxItem key={t.id} t={t} />) : (
          <div className="empty">
            {periodTx.length ? "조건에 맞는 거래가 없습니다." : `${periodLabel(data.period)}에 등록된 거래가 없습니다.`}
          </div>
        )}
      </div>
      <div className="btn-row">
        <Link href="/transactions/new" className="btn secondary"><Plus size={18} /> 직접 입력</Link>
        <Link href="/upload" className="btn secondary"><Upload size={18} /> 파일로 추가</Link>
      </div>
    </>
  );
}
