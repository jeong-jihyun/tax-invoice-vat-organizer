"use client";
import { useStore } from "@/lib/store";
import type { Business } from "@/lib/types";
import AiKeyCard from "@/components/AiKeyCard";
import type { Vehicle } from "@/lib/rules";
import { X } from "lucide-react";

export default function SettingsPage() {
  const { data, update, resetDemo, toast, forget } = useStore();
  const memo = Object.entries(data.partnerMemory ?? {}).sort((a, b) => b[1].at - a[1].at);
  const b = data.business;
  const setB = (patch: Partial<Business>) => update((d) => ({ ...d, business: { ...d.business, ...patch } }));
  const years = [2025, 2026, 2027];

  return (
    <>
      <h1>설정</h1>
      <p className="sub">사업자 정보와 과세기간을 정해요. 입력 즉시 이 기기에 저장됩니다.</p>
      <div className="grid2">
        <div className="card">
          <label className="field-label" htmlFor="per" style={{ marginTop: 0 }}>과세기간</label>
          <div className="split">
            <select id="per" className="field" value={data.period.year} onChange={(e) => update((d) => ({ ...d, period: { ...d.period, year: +e.target.value } }))}>
              {years.map((y) => <option key={y} value={y}>{y}년</option>)}
            </select>
            <select className="field" aria-label="기수" value={data.period.half} onChange={(e) => update((d) => ({ ...d, period: { ...d.period, half: +e.target.value as 1 | 2 } }))}>
              <option value={1}>1기 (1~6월)</option>
              <option value={2}>2기 (7~12월)</option>
            </select>
          </div>
          <label className="field-label" htmlFor="bn">상호</label>
          <input id="bn" className="field" value={b.name} onChange={(e) => setB({ name: e.target.value })} />
          <label className="field-label" htmlFor="bno">사업자등록번호</label>
          <input id="bno" className="field num" inputMode="numeric" placeholder="000-00-00000" value={b.bizNo} onChange={(e) => setB({ bizNo: e.target.value })} />
          <label className="field-label" htmlFor="veh">사업에 쓰는 차량</label>
          <select id="veh" className="field" value={data.vehicle ?? "미선택"} onChange={(e) => update((d) => ({ ...d, vehicle: e.target.value as Vehicle }))}>
            <option value="미선택">선택 안 함 (차량 지출은 확인 필요로)</option>
            <option value="없음">업무용 차량 없음</option>
            <option value="일반 승용차">일반 승용차 (8인승 이하, 경차 제외) — 불공제</option>
            <option value="경차·9인승 이상·화물차">경차·9인승 이상 승합·화물차 — 공제 가능</option>
          </select>
          <div className="split">
            <div>
              <label className="field-label" htmlFor="tt">과세 유형</label>
              <select id="tt" className="field" value={b.taxType} onChange={(e) => setB({ taxType: e.target.value as Business["taxType"] })}>
                <option>일반과세자</option><option>간이과세자</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="ind">업종</label>
              <input id="ind" className="field" value={b.industry} onChange={(e) => setB({ industry: e.target.value })} />
            </div>
          </div>
        </div>
        <div>
          <div className="card">
            <div className="kv"><span>저장 위치</span><b>이 기기(브라우저)</b></div>
            <div className="kv"><span>등록 거래</span><b className="num">{data.transactions.length}건</b></div>
            <div className="kv"><span>백업·복원</span><b>6단계에서 추가</b></div>
            <button className="btn danger" onClick={() => { if (confirm("모든 자료를 지우고 가상 예시로 되돌릴까요?")) { resetDemo(); toast("가상 예시로 되돌렸어요."); } }}>가상 예시로 초기화</button>
          </div>
          <div className="card">
            <b style={{ fontSize: 15 }}>기억한 거래처 {memo.length}곳</b>
            <p className="sub" style={{ marginTop: 4 }}>매입 거래를 확정하면 거래처별 분류를 기억해 다음 거래에 같은 후보로 제안해요.</p>
            {memo.length ? memo.map(([k, m]) => (
              <div className="memo-row" key={k}>
                <span className="ellipsis">{m.partner}</span>
                <span className={"pill " + (m.category === "공제 후보" ? "ok" : "red")} style={{ flex: "none" }}>{m.category}</span>
                <button className="icon-btn" aria-label={`${m.partner} 기억 지우기`} onClick={() => { forget(k); toast(`${m.partner} 기억을 지웠어요.`); }}><X size={16} /></button>
              </div>
            )) : <div className="empty">아직 기억한 거래처가 없어요.</div>}
          </div>
          <AiKeyCard />
          <div className="notice">사업자등록번호를 정확히 넣어 두면, 사진 읽기 때 내가 공급자인지(매출) 공급받는 자인지(매입) 자동으로 구분해요. 세무사 전달용 파일(엑셀/PDF) 만들기는 5단계에서 추가됩니다. 브라우저 기록을 지우면 자료도 지워지니, 6단계 백업 기능이 생기면 꼭 백업해 주세요.</div>
        </div>
      </div>
    </>
  );
}
