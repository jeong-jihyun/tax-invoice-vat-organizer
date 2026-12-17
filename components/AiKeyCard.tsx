"use client";
import { useState } from "react";
import { getKey, setKey, testKey } from "@/lib/ai";
import { useStore } from "@/lib/store";

export default function AiKeyCard() {
  const { toast } = useStore();
  const [saved, setSaved] = useState(!!getKey());
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="card" id="ai">
      <b style={{ fontSize: 15 }}>사진 자동 읽기 (Gemini)</b>
      <p className="sub" style={{ marginTop: 4 }}>
        세금계산서·영수증 사진에서 날짜·거래처·금액을 읽어 채워요. Google AI Studio의 무료 키가 필요하고, 키는 이 기기에만 저장돼요.
      </p>
      {saved ? (
        <>
          <div className="kv"><span>상태</span><b className="pill ok">키 등록됨</b></div>
          <button className="btn danger" onClick={() => { setKey(""); setSaved(false); toast("키를 지웠어요."); }}>키 지우기</button>
        </>
      ) : (
        <>
          <ol className="sub" style={{ paddingLeft: 18, margin: "10px 0 0", lineHeight: 1.8 }}>
            <li><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="link-btn" style={{ minHeight: 0 }}>Google AI Studio 키 만들기</a>를 열고 구글 계정으로 로그인</li>
            <li>&ldquo;API 키 만들기(Create API key)&rdquo; 버튼을 눌러 나온 키를 복사</li>
            <li>아래 칸에 붙여 넣고 저장</li>
          </ol>
          <label className="field-label" htmlFor="gk">Gemini API 키</label>
          <input id="gk" className="field" type="password" autoComplete="off" placeholder="AIza로 시작하는 키" value={val} onChange={(e) => setVal(e.target.value)} />
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn green" disabled={!val.trim() || busy} onClick={async () => {
            setBusy(true); setErr("");
            try { await testKey(val); setKey(val); setSaved(true); setVal(""); toast("키를 확인하고 저장했어요."); }
            catch (e) { setErr((e as Error).message); }
            finally { setBusy(false); }
          }}>{busy ? "확인 중…" : "키 확인 후 저장"}</button>
        </>
      )}
    </div>
  );
}
