"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, Mail, Send, Share2, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { CONSENT_TEXT, draftMail, getKey, giveConsent, hasConsent, type MailDraft, type MailKind } from "@/lib/ai";
import { buildContext, templateDraft } from "@/lib/mailContext";
import { buildXlsx, saveBlob, xlsxName } from "@/lib/exportXlsx";
import { summarize } from "@/lib/summary";
import { dot, won } from "@/lib/format";

const KINDS: { kind: MailKind; label: string; ph: string }[] = [
  { kind: "세무사 자료 전달", label: "세무사에게", ph: "예: 이번 기수 자료 정리해서 보냅니다. 주유비가 승용차라 불공제로 뒀는데 맞는지 봐 주세요. 25일까지 신고 부탁드려요." },
  { kind: "거래처 증빙 요청", label: "거래처에", ph: "예: 7월에 매장 수리하고 카드로 안 냈어요. 세금계산서를 아직 못 받았으니 이번 달 안에 발행해 달라고 해 주세요." },
  { kind: "자유 작성", label: "자유롭게", ph: "누구에게 어떤 내용을 보낼지 편하게 적어 주세요." },
];
const ADDR = "vatdrawer:mail-to";
const loadAddr = (k: MailKind) => { try { return (JSON.parse(localStorage.getItem(ADDR) || "{}") as Record<string, string>)[k] || ""; } catch { return ""; } };
const saveAddr = (k: MailKind, v: string) => { try { const o = JSON.parse(localStorage.getItem(ADDR) || "{}"); o[k] = v; localStorage.setItem(ADDR, JSON.stringify(o)); } catch { /* 무시 */ } };

function MailInner() {
  const q = useSearchParams();
  const { data, periodTx, toast } = useStore();
  const [kind, setKind] = useState<MailKind>(q.get("kind") === "vendor" ? "거래처 증빙 요청" : q.get("kind") === "free" ? "자유 작성" : "세무사 자료 전달");
  const [txId, setTxId] = useState(q.get("tx") || "");
  const [to, setTo] = useState("");
  const [situation, setSituation] = useState("");
  const [attach, setAttach] = useState(true);
  const [draft, setDraft] = useState<MailDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const hasKey = getKey() !== "";

  useEffect(() => { setTo(loadAddr(kind)); setDraft(null); setErr(""); }, [kind]);
  const buyTx = useMemo(() => periodTx.filter((t) => t.kind === "매입").sort((a, b) =>
    Number(!!b.flags?.includes("자료 대기") || b.docType === "기타") - Number(!!a.flags?.includes("자료 대기") || a.docType === "기타")), [periodTx]);
  const tx = data.transactions.find((t) => t.id === txId);
  const meta = KINDS.find((k) => k.kind === kind)!;
  const withFile = kind === "세무사 자료 전달" && attach;

  const write = async () => {
    if (kind === "거래처 증빙 요청" && !tx) return setErr("증빙을 요청할 거래를 골라 주세요.");
    setErr(""); setMsg("");
    if (!hasKey) { setDraft(templateDraft(kind, situation, data, periodTx, tx, withFile)); return; }
    if (!hasConsent()) { if (!confirm(CONSENT_TEXT.replace("사진(또는 PDF)이", "적은 내용과 진행 상황 요약이"))) return; giveConsent(); }
    setBusy(true);
    try { setDraft(await draftMail(kind, situation, buildContext(kind, data, periodTx, tx, withFile), setMsg)); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); setMsg(""); }
  };

  const file = async () => new File([await buildXlsx(data, periodTx, summarize(periodTx))], xlsxName(data), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const canShareFiles = typeof navigator !== "undefined" && "canShare" in navigator;

  const openMailApp = async () => {
    if (!draft) return;
    if (to) saveAddr(kind, to);
    if (withFile) { saveBlob(await file(), xlsxName(data)); toast("엑셀 파일을 내려받았어요. 메일에 첨부해 주세요."); }
    const url = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
    window.location.href = url;
  };
  const shareWithFile = async () => {
    if (!draft) return;
    if (to) saveAddr(kind, to);
    try {
      const f = await file();
      if (!navigator.canShare?.({ files: [f] })) { toast("이 기기에서는 첨부 공유가 안 돼요. '메일 앱 열기'를 써 주세요."); return; }
      if (to) await navigator.clipboard?.writeText(to).catch(() => undefined);
      await navigator.share({ files: [f], title: draft.subject, text: draft.body });
      if (to) toast("받는 사람 주소를 복사해 두었어요. 메일 앱에서 붙여 넣어 주세요.");
    } catch (e) { if ((e as Error).name !== "AbortError") toast("공유를 열지 못했어요. '메일 앱 열기'를 써 주세요."); }
  };

  return (
    <>
      <p className="eyebrow">AI 메일 쓰기</p>
      <h1>상황만 적으면 메일을 써 드려요</h1>
      <p className="sub">앱에 정리된 진행 상황을 함께 넣어 정중한 업무 메일로 다듬고, 내 메일 앱으로 넘겨요.</p>
      <div className="tabs" role="tablist" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {KINDS.map((k) => <button key={k.kind} role="tab" aria-selected={kind === k.kind} className={kind === k.kind ? "on" : ""} onClick={() => setKind(k.kind)}>{k.label}</button>)}
      </div>
      <div className="grid2">
        <div className="card">
          {kind === "거래처 증빙 요청" && (
            <>
              <label className="field-label" htmlFor="tx" style={{ marginTop: 0 }}>증빙을 요청할 거래</label>
              <select id="tx" className="field" value={txId} onChange={(e) => setTxId(e.target.value)}>
                <option value="">거래 선택</option>
                {buyTx.map((t) => <option key={t.id} value={t.id}>{t.flags?.includes("자료 대기") || t.docType === "기타" ? "[증빙 없음] " : ""}{dot(t.date)} {t.partner} {won(t.supply + t.vat)}</option>)}
              </select>
            </>
          )}
          <label className="field-label" htmlFor="to" style={kind === "거래처 증빙 요청" ? undefined : { marginTop: 0 }}>받는 사람 이메일 <span className="sub" style={{ display: "inline" }}>(선택, 다음에도 기억)</span></label>
          <input id="to" className="field" type="email" inputMode="email" placeholder="name@example.com" value={to} onChange={(e) => setTo(e.target.value)} />
          <label className="field-label" htmlFor="sit">지금 상황을 편하게 적어 주세요</label>
          <textarea id="sit" className="field" style={{ minHeight: 130 }} placeholder={meta.ph} value={situation} onChange={(e) => setSituation(e.target.value)} />
          {kind === "세무사 자료 전달" && (
            <label className="check" style={{ borderBottom: 0 }}><input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />신고 준비 엑셀 파일 첨부</label>
          )}
          <button className="btn green" disabled={busy} onClick={write}>
            <Sparkles size={17} /> {busy ? "메일 쓰는 중…" : hasKey ? (draft ? "AI로 다시 쓰기" : "AI로 메일 쓰기") : "기본 문장으로 쓰기"}
          </button>
          {busy && msg && <p className="sub" style={{ marginTop: 8 }}>{msg}</p>}
          {err && <p className="err" role="alert">{err}</p>}
          {!hasKey && <p className="sub" style={{ marginTop: 10 }}>AI로 다듬으려면 <Link href="/settings#ai" className="link-btn" style={{ minHeight: 0 }}>설정에서 Gemini 키</Link>를 넣어 주세요. 지금은 기본 문장으로 써 드려요.</p>}
          {hasKey && <p className="sub" style={{ marginTop: 10 }}>적은 내용과 진행 상황 요약(건수·금액, 거래처 이름)이 Google Gemini로 보내져요.</p>}
        </div>
        <div className="card">
          {draft ? (
            <>
              <label className="field-label" htmlFor="sj" style={{ marginTop: 0 }}>제목</label>
              <input id="sj" className="field" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
              <label className="field-label" htmlFor="bd">본문 <span className="sub" style={{ display: "inline" }}>([대괄호]는 직접 채워 주세요)</span></label>
              <textarea id="bd" className="field" style={{ minHeight: 320 }} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              <button className="btn" onClick={openMailApp}><Send size={17} /> 메일 앱 열기{withFile ? " (엑셀은 내려받아 첨부)" : ""}</button>
              {withFile && canShareFiles && <button className="btn secondary" onClick={shareWithFile}><Share2 size={17} /> 엑셀 첨부해서 공유 (휴대폰)</button>}
              <button className="btn secondary" onClick={async () => { await navigator.clipboard?.writeText(`${draft.subject}\n\n${draft.body}`); toast("제목과 본문을 복사했어요."); }}><Copy size={17} /> 제목·본문 복사</button>
              <div className="notice">보내기 전에 금액·날짜·받는 사람을 꼭 확인해 주세요. 메일은 내 메일 앱에서 직접 보내요.</div>
            </>
          ) : (
            <div className="empty"><Mail size={28} /><p style={{ margin: "10px 0 0" }}>왼쪽에 상황을 적고 &lsquo;메일 쓰기&rsquo;를 누르면<br />여기에 초안이 나와요. 보내기 전에 고칠 수 있어요.</p></div>
          )}
        </div>
      </div>
    </>
  );
}

export default function MailPage() {
  return <Suspense fallback={<p className="sub">불러오는 중…</p>}><MailInner /></Suspense>;
}
