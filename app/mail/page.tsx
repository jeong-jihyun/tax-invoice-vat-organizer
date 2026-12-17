"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, History, Mail, Send, Share2, Sparkles, Trash2, X } from "lucide-react";
import type { MailRecord } from "@/lib/types";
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
  const { data, periodTx, toast, update } = useStore();
  const history = data.mailHistory ?? [];
  const [curId, setCurId] = useState("");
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
  const [picker, setPicker] = useState(false);

  const skipReset = useRef(false);
  useEffect(() => {
    if (skipReset.current) { skipReset.current = false; return; }
    setTo(loadAddr(kind)); setDraft(null); setErr(""); setCurId("");
  }, [kind]);

  /** 새 초안을 이력 맨 위에 저장 (최근 50개) */
  const record = (d: MailDraft, byAi: boolean) => {
    const rec: MailRecord = { id: crypto.randomUUID(), at: Date.now(), kind, to, situation, txId: txId || undefined, attach, subject: d.subject, body: d.body, byAi };
    update((x) => ({ ...x, mailHistory: [rec, ...(x.mailHistory ?? [])].slice(0, 50) }));
    setCurId(rec.id);
  };
  /** 초안을 고치면 지금 이력 항목에도 반영 */
  const editDraft = (d: MailDraft) => {
    setDraft(d);
    if (curId) update((x) => ({ ...x, mailHistory: (x.mailHistory ?? []).map((r) => (r.id === curId ? { ...r, subject: d.subject, body: d.body, to } : r)) }));
  };
  const loadRecord = (r: MailRecord) => {
    if (r.kind !== kind) skipReset.current = true;
    setKind(r.kind); setTo(r.to); setSituation(r.situation); setTxId(r.txId ?? ""); setAttach(r.attach);
    setDraft({ subject: r.subject, body: r.body }); setCurId(r.id); setErr("");
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast("이전에 쓴 메일을 불러왔어요.");
  };
  const buyTx = useMemo(() => periodTx.filter((t) => t.kind === "매입").sort((a, b) =>
    Number(!!b.flags?.includes("자료 대기") || b.docType === "기타") - Number(!!a.flags?.includes("자료 대기") || a.docType === "기타")), [periodTx]);
  const tx = data.transactions.find((t) => t.id === txId);
  const meta = KINDS.find((k) => k.kind === kind)!;
  const withFile = kind === "세무사 자료 전달" && attach;

  const write = async () => {
    if (kind === "거래처 증빙 요청" && !tx) return setErr("증빙을 요청할 거래를 골라 주세요.");
    setErr(""); setMsg("");
    if (!hasKey) { const d = templateDraft(kind, situation, data, periodTx, tx, withFile); setDraft(d); record(d, false); return; }
    if (!hasConsent()) { if (!confirm(CONSENT_TEXT.replace("사진(또는 PDF)이", "적은 내용과 진행 상황 요약이"))) return; giveConsent(); }
    setBusy(true);
    try { const d = await draftMail(kind, situation, buildContext(kind, data, periodTx, tx, withFile), setMsg); setDraft(d); record(d, true); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); setMsg(""); }
  };

  const file = async () => new File([await buildXlsx(data, periodTx, summarize(periodTx))], xlsxName(data), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

  /** 보낼 때마다 앱을 고르게 함 (휴대폰 '항상 이 앱' 설정과 상관없이) */
  type Way = "share" | "outlook" | "gmail" | "naver" | "default" | "outlookWeb" | "gmailWeb";
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isMobile = isAndroid || isIOS;
  const APPS: Record<string, { name: string; pkg: string; ios?: (q: { to: string; su: string; bd: string }) => string }> = {
    outlook: { name: "Outlook", pkg: "com.microsoft.office.outlook", ios: (q) => `ms-outlook://compose?to=${q.to}&subject=${q.su}&body=${q.bd}` },
    gmail: { name: "Gmail", pkg: "com.google.android.gm", ios: (q) => `googlegmail://co?to=${q.to}&subject=${q.su}&body=${q.bd}` },
    naver: { name: "네이버 메일", pkg: "com.nhn.android.mail" },
  };

  const send = async (way: Way) => {
    if (!draft) return;
    setPicker(false);
    if (to) saveAddr(kind, to);
    const su = encodeURIComponent(draft.subject), bd = encodeURIComponent(draft.body), t = encodeURIComponent(to);
    if (way === "share") {
      try {
        const files = withFile ? [await file()] : [];
        if (files.length && !navigator.canShare?.({ files })) { toast("이 기기에서는 첨부 공유가 안 돼요. 다른 방법을 골라 주세요."); setPicker(true); return; }
        if (to) await navigator.clipboard?.writeText(to).catch(() => undefined);
        await navigator.share({ ...(files.length ? { files } : {}), title: draft.subject, text: draft.body });
        if (to) toast("받는 사람 주소를 복사해 두었어요. 메일 앱에서 붙여 넣어 주세요.");
      } catch (e) { if ((e as Error).name !== "AbortError") { toast("공유 창을 열지 못했어요. 다른 방법을 골라 주세요."); setPicker(true); } }
      return;
    }
    if (withFile) { saveBlob(await file(), xlsxName(data)); toast("엑셀 파일을 내려받았어요. 메일에 첨부해 주세요."); }
    const mailto = `mailto:${t}?subject=${su}&body=${bd}`;
    if (way === "outlookWeb") { window.open(`https://outlook.live.com/mail/0/deeplink/compose?to=${t}&subject=${su}&body=${bd}`, "_blank", "noopener"); return; }
    if (way === "gmailWeb") { window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${t}&su=${su}&body=${bd}`, "_blank", "noopener"); return; }
    if (way === "default") { window.location.href = mailto; return; }
    const app = APPS[way];
    if (isAndroid) {
      // 그 앱을 콕 집어 '메일 쓰기'로 열기. 앱이 없으면 이 화면으로 돌아와 안내
      const back = encodeURIComponent(`${location.origin}/mail?noapp=${way}`);
      window.location.href = `intent:${t}?subject=${su}&body=${bd}#Intent;scheme=mailto;action=android.intent.action.SENDTO;package=${app.pkg};S.browser_fallback_url=${back};end`;
      return;
    }
    if (isIOS && app.ios) {
      const left = Date.now();
      window.location.href = app.ios({ to: t, su, bd });
      setTimeout(() => { if (document.visibilityState === "visible" && Date.now() - left < 2500) { toast(`${app.name} 앱이 없거나 열리지 않았어요. 다른 방법을 골라 주세요.`); setPicker(true); } }, 1800);
      return;
    }
    window.location.href = mailto;
  };

  // 휴대폰에 그 앱이 없어서 돌아온 경우: 마지막 초안을 다시 띄우고 안내
  const noApp = q.get("noapp");
  useEffect(() => {
    if (!noApp) return;
    const last = (data.mailHistory ?? [])[0];
    if (last) { if (last.kind !== kind) skipReset.current = true; setKind(last.kind); setTo(last.to); setSituation(last.situation); setTxId(last.txId ?? ""); setAttach(last.attach); setDraft({ subject: last.subject, body: last.body }); setCurId(last.id); setPicker(true); }
    toast(`${APPS[noApp]?.name ?? "그"} 앱이 설치되어 있지 않아요. 다른 방법을 골라 주세요.`);
    window.history.replaceState(null, "", "/mail");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const att = withFile ? " · 엑셀은 내려받아 첨부" : "";
  const WAYS: { way: Way; title: string; desc: string; show: boolean }[] = isMobile ? [
    { way: "outlook", title: "Outlook 앱", desc: "받는 사람·제목·본문이 채워진 채로 열림" + att, show: true },
    { way: "gmail", title: "Gmail 앱", desc: "받는 사람·제목·본문이 채워진 채로 열림" + att, show: true },
    { way: "naver", title: "네이버 메일 앱", desc: "받는 사람·제목·본문이 채워진 채로 열림" + att, show: isAndroid },
    { way: "default", title: "다른 메일 앱", desc: "휴대폰의 메일 앱 목록에서 고르기" + att, show: true },
    { way: "share", title: "엑셀 첨부해서 공유", desc: "메일 앱으로 공유하면 엑셀이 첨부됨 · 받는 사람은 붙여 넣기", show: canShare && withFile },
  ] : [
    { way: "outlookWeb", title: "Outlook (웹)", desc: "outlook.live.com에서 받는 사람·제목·본문이 채워진 채로 열림 (로그인 필요)" + att, show: true },
    { way: "gmailWeb", title: "Gmail (웹)", desc: "받는 사람·제목·본문이 채워진 채로 열림" + att, show: true },
    { way: "default", title: "PC 메일 프로그램", desc: "PC에 정해진 메일 프로그램(Outlook 프로그램 등)으로 열기" + att, show: true },
  ];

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
              <input id="sj" className="field" value={draft.subject} onChange={(e) => editDraft({ ...draft, subject: e.target.value })} />
              <label className="field-label" htmlFor="bd">본문 <span className="sub" style={{ display: "inline" }}>([대괄호]는 직접 채워 주세요)</span></label>
              <textarea id="bd" className="field" style={{ minHeight: 320 }} value={draft.body} onChange={(e) => editDraft({ ...draft, body: e.target.value })} />
              <button className="btn" onClick={() => setPicker(true)}><Send size={17} /> 메일 보내기</button>
              <button className="btn secondary" onClick={async () => { await navigator.clipboard?.writeText(`${draft.subject}\n\n${draft.body}`); toast("제목과 본문을 복사했어요."); }}><Copy size={17} /> 제목·본문 복사</button>
              <div className="notice">보내기 전에 금액·날짜·받는 사람을 꼭 확인해 주세요. 메일은 내 메일 앱에서 직접 보내요.</div>
            </>
          ) : (
            <div className="empty"><Mail size={28} /><p style={{ margin: "10px 0 0" }}>왼쪽에 상황을 적고 &lsquo;메일 쓰기&rsquo;를 누르면<br />여기에 초안이 나와요. 보내기 전에 고칠 수 있어요.</p></div>
          )}
        </div>
      </div>

      <div className="section-head">
        <h2><History size={17} style={{ verticalAlign: -3 }} /> 작성 이력 <span className="sub" style={{ display: "inline" }}>{history.length}개</span></h2>
        {history.length > 0 && <button className="text-btn" onClick={() => { if (confirm("작성 이력을 모두 지울까요?")) { update((x) => ({ ...x, mailHistory: [] })); setCurId(""); } }}>모두 지우기</button>}
      </div>
      <p className="sub" style={{ marginTop: 2 }}>메일을 쓰거나 다시 쓸 때마다 저장돼요. 고친 내용도 함께 저장되고, 이 기기에만 남아요.</p>
      <div className="card flush">
        {history.length ? history.map((r) => (
          <div className={"item hist" + (r.id === curId ? " on" : "")} key={r.id}>
            <span className="avatar">{r.byAi ? <Sparkles size={17} /> : <Mail size={17} />}</span>
            <span className="item-main">
              <b className="ellipsis">{r.subject}</b>
              <small className="ellipsis">{new Date(r.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} · {r.kind}{r.to ? ` · ${r.to}` : ""}{r.id === curId ? " · 지금 보는 중" : ""}</small>
            </span>
            <button className="btn-sm" onClick={() => loadRecord(r)}>불러오기</button>
            <button className="icon-btn" aria-label="이 이력 지우기" onClick={() => { update((x) => ({ ...x, mailHistory: (x.mailHistory ?? []).filter((y) => y.id !== r.id) })); if (r.id === curId) setCurId(""); }}><Trash2 size={16} /></button>
          </div>
        )) : <div className="empty">아직 쓴 메일이 없어요.</div>}
      </div>
      {picker && (
        <div className="sheet-bg" role="presentation" onClick={() => setPicker(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="메일 보낼 앱 고르기" onClick={(e) => e.stopPropagation()}>
            <div className="head-row" style={{ alignItems: "center" }}>
              <b style={{ fontSize: 17, color: "var(--navy)" }}>어떤 앱으로 보낼까요?</b>
              <button className="icon-btn" aria-label="닫기" onClick={() => setPicker(false)}><X size={18} /></button>
            </div>
            <p className="sub" style={{ margin: "4px 0 8px" }}>보낼 때마다 여기서 골라요.</p>
            {WAYS.filter((w) => w.show).map((w) => (
              <button key={w.way} className="way" onClick={() => send(w.way)}>
                <span className="avatar">{w.way === "share" ? <Share2 size={18} /> : <Mail size={18} />}</span>
                <span className="item-main"><b>{w.title}</b><small>{w.desc}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export default function MailPage() {
  return <Suspense fallback={<p className="sub">불러오는 중…</p>}><MailInner /></Suspense>;
}
