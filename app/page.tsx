"use client";
import Link from "next/link";
import { Plus, ListOrdered, ClipboardCheck, ArrowRight, Mail } from "lucide-react";
import { useStore } from "@/lib/store";
import { demoData } from "@/lib/demo";
import { lastBackup } from "@/lib/backup";
import { useEffect, useState } from "react";
import { periodLabel } from "@/lib/format";
import TxItem from "@/components/TxItem";
import DemoBar from "@/components/DemoBar";

export default function Home() {
  const { data, periodTx, update, toast } = useStore();
  const pending = periodTx.filter((t) => t.status === "검토 필요");
  const dup = periodTx.filter((t) => t.flags?.includes("중복 의심")).length;
  const wait = periodTx.filter((t) => t.flags?.includes("자료 대기")).length;
  const [needBackup, setNeedBackup] = useState(false);
  useEffect(() => {
    const l = lastBackup();
    setNeedBackup(!data.isDemo && data.transactions.length > 0 && (!l || Date.now() - l > 14 * 86400000));
  }, [data.isDemo, data.transactions.length]);
  const rate = periodTx.length ? Math.round(((periodTx.length - pending.length) / periodTx.length) * 100) : 0;

  return (
    <>
      <DemoBar />
      {needBackup && (
        <div className="demo-bar" role="note" style={{ background: "#eff5f8", color: "#35556a" }}>
          <span>자료가 이 기기에만 있어요. 2주에 한 번은 백업해 두세요.</span>
          <Link href="/settings#backup" className="btn-sm" style={{ minHeight: 34, background: "#fff", color: "var(--navy)" }}>백업하기</Link>
        </div>
      )}
      <p className="eyebrow">VAT DRAWER · {periodLabel(data.period)}</p>
      <h1>증빙 정리, 한눈에.</h1>
      <p className="sub">신고 전에 확인할 항목부터 차근차근 정리해요.</p>

      <div className="grid2 wide-left">
        <div>
          <div className="hero" style={{ marginTop: 18 }}>
            <p className="eyebrow">신고 준비 진행률 · 확정 {periodTx.length - pending.length}/{periodTx.length}건</p>
            <div className="amount num">{rate}<span style={{ fontSize: 17 }}>%</span></div>
            <p className="caption">{pending.length ? `확인이 필요한 거래 ${pending.length}건이 남아 있어요.` : periodTx.length ? "모든 거래를 확인했어요." : "아직 이 기간에 등록된 거래가 없어요."}</p>
            <div className="progress"><span style={{ width: rate + "%" }} /></div>
            <Link href="/filing" className="btn-light">신고 준비 현황 보기 <ArrowRight size={16} /></Link>
          </div>
          <div className="metrics">
            <Link href="/review" className="metric"><b className="num">{pending.length}</b><span>확인 필요</span></Link>
            <Link href="/review" className="metric"><b className="num">{dup}</b><span>중복 의심</span></Link>
            <Link href="/review" className="metric"><b className="num">{wait}</b><span>자료 대기</span></Link>
          </div>
          <div className="section-head"><h2>빠른 작업</h2></div>
          <div className="quick" style={{ marginTop: 4 }}>
            <Link href="/upload"><i><Plus size={20} /></i>자료 추가</Link>
            <Link href="/transactions"><i><ListOrdered size={20} /></i>거래 확인</Link>
            <Link href="/review"><i><ClipboardCheck size={20} /></i>검토 시작</Link>
            <Link href="/mail"><i><Mail size={20} /></i>메일 쓰기</Link>
          </div>
        </div>
        <div>
          <div className="section-head">
            <h2>먼저 확인해 주세요</h2>
            <Link href="/review" className="text-btn">모두 보기</Link>
          </div>
          <div className="card flush">
            {pending.length ? pending.slice(0, 4).map((t) => <TxItem key={t.id} t={t} showReason />) : <div className="empty">확인할 거래가 없어요.</div>}
          </div>
          {data.transactions.length === 0 && (
            <div className="card">
              <b style={{ fontSize: 15 }}>서랍이 비어 있어요</b>
              <p className="sub" style={{ marginTop: 4 }}>거래를 직접 입력하거나, 사용법을 익히려면 가상 예시를 다시 불러오세요.</p>
              <div className="btn-row">
                <Link href="/transactions/new" className="btn green">거래 직접 입력</Link>
                <button className="btn secondary" onClick={() => { update((d) => ({ ...demoData(), business: d.isDemo ? demoData().business : d.business })); toast("가상 예시 10건을 다시 불러왔어요."); }}>예시 다시 불러오기</button>
              </div>
            </div>
          )}
          <div className="notice">자동 분류는 참고용 후보입니다. 공제 여부는 증빙과 거래 목적을 확인한 뒤 직접 결정해 주세요. 이 서비스는 세무 자문·신고 대행이 아닙니다.</div>
        </div>
      </div>
    </>
  );
}
