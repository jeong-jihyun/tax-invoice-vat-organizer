"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { classify } from "@/lib/rules";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { CONSENT_TEXT, getKey, giveConsent, hasConsent, readReceipt, type OcrResult } from "@/lib/ai";
import type { Attachment, Category, DocType, Kind, Status, Transaction } from "@/lib/types";
import { AttachButton, AttachmentList } from "./Attachments";
import { deleteFile } from "@/lib/files";
import { today, won } from "@/lib/format";

export type TxInput = Omit<Transaction, "id" | "createdAt" | "updatedAt">;

const DOCS: DocType[] = ["전자세금계산서", "종이세금계산서", "카드", "현금영수증", "기타"];
const BUY: Category[] = ["공제 후보", "불공제 후보"];
const SELL: Category[] = ["과세 매출", "영세율 매출", "면세"];

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const fmt = (n: number) => (n ? n.toLocaleString("ko-KR") : "");
const zeroVat = (c: Category) => c === "영세율 매출" || c === "면세";

function split(amount: number, mode: "total" | "supply", cat: Category) {
  if (zeroVat(cat)) return { supply: amount, vat: 0 };
  if (mode === "supply") return { supply: amount, vat: Math.round(amount * 0.1) };
  const supply = Math.round(amount / 1.1);
  return { supply, vat: amount - supply };
}

export default function TxForm({ initial, initialAttachments, autoRead, submitLabel, onSubmit }: { initial?: Transaction; initialAttachments?: Attachment[]; autoRead?: boolean; submitLabel: string; onSubmit: (t: TxInput) => void }) {
  const { data, toast, ruleCtx } = useStore();
  const [atts, setAtts] = useState<Attachment[]>(initial?.attachments ?? initialAttachments ?? []);
  const [kind, setKind] = useState<Kind>(initial?.kind ?? "매입");
  const [date, setDate] = useState(initial?.date ?? today());
  const [docType, setDocType] = useState<DocType>(initial?.docType ?? "카드");
  const [partner, setPartner] = useState(initial?.partner ?? "");
  const [bizNo, setBizNo] = useState(initial?.bizNo ?? "");
  const [item, setItem] = useState(initial?.item ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "공제 후보");
  const [mode, setMode] = useState<"total" | "supply">("total");
  const [amount, setAmount] = useState(initial ? initial.supply + initial.vat : 0);
  const [supply, setSupply] = useState(initial?.supply ?? 0);
  const [vat, setVat] = useState(initial?.vat ?? 0);
  const [status, setStatus] = useState<Status>(initial?.status ?? "검토 필요");
  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [err, setErr] = useState("");

  const recalc = (a: number, m = mode, c = category) => {
    const r = split(a, m, c);
    setSupply(r.supply);
    setVat(r.vat);
  };
  const [ocr, setOcr] = useState<OcrResult | null>(null);
  const [reading, setReading] = useState(false);
  const [ocrErr, setOcrErr] = useState("");
  const [ocrMsg, setOcrMsg] = useState("");
  const fromAi = useRef(false);
  const partyFor = (k: Kind, r: OcrResult) => (k === "매입" ? r.supplier : r.buyer);
  const changeKind = (k: Kind) => {
    setKind(k);
    const c = k === "매입" ? "공제 후보" : "과세 매출";
    setCategory(c);
    if (ocr) {
      const p = partyFor(k, ocr);
      if (p.name) setPartner(p.name);
      setBizNo(p.bizNo ?? "");
    } else recalc(amount, mode, c);
  };

  const readPhoto = async () => {
    const target = atts.find((a) => a.type.startsWith("image/") || a.type.includes("pdf"));
    if (!target) return toast("읽을 사진이나 PDF를 먼저 붙여 주세요.");
    if (!getKey()) return toast("설정에서 Gemini 키를 먼저 넣어 주세요.");
    if (!hasConsent()) { if (!confirm(CONSENT_TEXT)) return; giveConsent(); }
    setReading(true); setErr(""); setOcrErr("");
    try {
      const r = await readReceipt(target.id, setOcrMsg);
      const mine = data.business.bizNo.replace(/\D/g, "");
      const k: Kind = mine && r.supplier.bizNo === mine ? "매출" : mine && r.buyer.bizNo === mine ? "매입" : kind;
      const p = partyFor(k, r);
      setOcr(r); setKind(k); fromAi.current = true;
      setCategory(k === "매입" ? "공제 후보" : "과세 매출");
      if (r.date) setDate(r.date);
      setDocType(r.docType);
      if (p.name) setPartner(p.name);
      setBizNo(p.bizNo ?? "");
      if (r.item) setItem(r.item);
      if (r.supply != null) {
        const v = r.vat ?? 0;
        setMode("supply"); setAmount(r.supply); setSupply(r.supply); setVat(v);
      }
      toast("사진에서 읽었어요. 값이 증빙과 같은지 확인해 주세요.");
    } catch (e) {
      setOcrErr((e as Error).message || "사진을 읽지 못했어요.");
    } finally { setReading(false); setOcrMsg(""); }
  };
  // 매입은 입력 내용으로 분류 후보를 바로 제안 (사용자가 분류를 직접 고르면 그 뒤로는 바꾸지 않음)
  const catTouched = useRef(!!initial);
  const suggestion = useMemo(() => classify({ kind, docType, partner, item, memo, vat, bizNo }, ruleCtx), [kind, docType, partner, item, memo, vat, bizNo, ruleCtx]);
  useEffect(() => {
    if (kind === "매입" && !catTouched.current && (partner || item)) setCategory(suggestion.category);
  }, [suggestion, kind, partner, item]);
  const started = useRef(false);
  useEffect(() => {
    if (autoRead && !started.current && atts.length && getKey() && hasConsent()) { started.current = true; readPhoto(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr("거래일을 입력해 주세요.");
    if (!partner.trim()) return setErr("거래처를 입력해 주세요.");
    if (supply <= 0) return setErr("금액을 입력해 주세요.");
    if (bizNo && bizNo.replace(/\D/g, "").length !== 10) return setErr("사업자등록번호는 숫자 10자리입니다.");
    setErr("");
    const nb = bizNo.replace(/\D/g, "");
    onSubmit({
      kind, date, docType, partner: partner.trim(), item: item.trim() || "-",
      bizNo: bizNo ? `${nb.slice(0, 3)}-${nb.slice(3, 5)}-${nb.slice(5)}` : undefined,
      supply, vat, category, status, memo: memo.trim(),
      reason: initial?.reason ?? ((fromAi.current ? "사진에서 AI가 읽은 거래예요. 금액·날짜가 증빙과 같은지 확인해 주세요. " : "") +
        (kind === "매출" || suggestion.category === category ? suggestion.reason : "자동 제안과 다르게 직접 분류한 거래예요. 판단 근거를 메모해 두세요.")),
      rule: initial?.rule ?? (kind === "매출" || suggestion.category === category ? suggestion.rule : "직접 선택"),
      flags: status === "확정" ? [] : atts.length ? initial?.flags?.filter((f) => f !== "자료 대기")
        : initial ? initial.flags : suggestion.noProof ? ["자료 대기"] : undefined,
      attachments: atts,
    });
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid2">
        <div className="card">
          <span className="field-label" style={{ marginTop: 0 }}>구분</span>
          <div className="seg" role="radiogroup" aria-label="구분">
            {(["매입", "매출"] as Kind[]).map((k) => (
              <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => changeKind(k)}>
                {k === "매입" ? "매입 (산 것)" : "매출 (판 것)"}
              </button>
            ))}
          </div>
          <div className="split">
            <div>
              <label className="field-label" htmlFor="date">거래일</label>
              <input id="date" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="doc">증빙 유형</label>
              <select id="doc" className="field" value={docType} onChange={(e) => setDocType(e.target.value as DocType)}>
                {DOCS.map((d) => <option key={d}>{d}</option>)}
              </select>
            </div>
          </div>
          <label className="field-label" htmlFor="pt">거래처</label>
          <input id="pt" className="field" placeholder="예: 가상문구" value={partner} onChange={(e) => setPartner(e.target.value)} />
          <label className="field-label" htmlFor="bz">거래처 사업자등록번호 <span className="sub" style={{ display: "inline" }}>(선택)</span></label>
          <input id="bz" className="field num" inputMode="numeric" placeholder="000-00-00000" value={bizNo} onChange={(e) => setBizNo(e.target.value)} />
          <label className="field-label" htmlFor="it">품목·내용</label>
          <input id="it" className="field" placeholder="예: 사무용품" value={item} onChange={(e) => setItem(e.target.value)} />
          <span className="field-label">증빙 사진·PDF <span className="sub" style={{ display: "inline" }}>(선택, 이 기기에만 저장)</span></span>
          <AttachmentList items={atts} onRemove={(a) => { setAtts((x) => x.filter((y) => y.id !== a.id)); if (!initial?.attachments?.some((y) => y.id === a.id)) deleteFile(a.id); }} />
          <AttachButton onAdd={(a) => setAtts((x) => [...x, ...a])} />
          {atts.length > 0 && (getKey()
            ? <button type="button" className="btn green" disabled={reading} onClick={readPhoto}><Sparkles size={17} /> {reading ? "사진 읽는 중…" : "사진에서 내용 자동으로 채우기"}</button>
            : <p className="sub" style={{ marginTop: 10 }}>사진 속 날짜·금액을 자동으로 채우려면 <Link href="/settings#ai" className="link-btn" style={{ minHeight: 0 }}>설정에서 Gemini 키</Link>를 넣어 주세요.</p>)}
          {reading && ocrMsg && <p className="sub" style={{ marginTop: 8 }}>{ocrMsg}</p>}
          {ocrErr && <p className="err" role="alert">{ocrErr}</p>}
          {ocr && (
            <div className="notice">
              AI가 읽은 값으로 채웠어요. 저장 전에 증빙과 꼭 대조해 주세요.<br />
              공급자: {ocr.supplier.name ?? "?"} · 공급받는자: {ocr.buyer.name ?? "?"} · 합계 {ocr.total != null ? won(ocr.total) : "?"}
              {ocr.total != null && ocr.supply != null && ocr.vat != null && ocr.total !== ocr.supply + ocr.vat && <><br /><b style={{ color: "var(--red)" }}>합계와 공급가액+세액이 달라요. 금액을 확인해 주세요.</b></>}
            </div>
          )}
        </div>
        <div className="card">
          <label className="field-label" htmlFor="cat" style={{ marginTop: 0 }}>분류</label>
          <select id="cat" className="field" value={category} onChange={(e) => { const c = e.target.value as Category; catTouched.current = true; setCategory(c); recalc(amount, mode, c); }}>
            {(kind === "매입" ? BUY : SELL).map((c) => <option key={c}>{c}</option>)}
          </select>
          {kind === "매입" && (partner || item) && (
            <p className="hint"><b>자동 제안 · {suggestion.rule}</b> {suggestion.category !== category ? `(제안: ${suggestion.category}) ` : ""}{suggestion.reason}</p>
          )}
          <span className="field-label">금액 입력 방식</span>
          <div className="seg" role="radiogroup" aria-label="금액 입력 방식">
            <button type="button" role="radio" aria-checked={mode === "total"} className={mode === "total" ? "on" : ""} onClick={() => { setMode("total"); recalc(amount, "total"); }}>합계(부가세 포함)</button>
            <button type="button" role="radio" aria-checked={mode === "supply"} className={mode === "supply" ? "on" : ""} onClick={() => { setMode("supply"); recalc(amount, "supply"); }}>공급가액</button>
          </div>
          <label className="field-label" htmlFor="amt">{mode === "total" ? "합계 금액" : "공급가액"}</label>
          <input id="amt" className="field num" inputMode="numeric" placeholder="0" value={fmt(amount)}
            onChange={(e) => { const n = toNum(e.target.value); setAmount(n); recalc(n); }} />
          <div className="split">
            <div>
              <label className="field-label" htmlFor="sp">공급가액</label>
              <input id="sp" className="field num" inputMode="numeric" value={fmt(supply)} onChange={(e) => setSupply(toNum(e.target.value))} />
            </div>
            <div>
              <label className="field-label" htmlFor="vt">세액</label>
              <input id="vt" className="field num" inputMode="numeric" value={fmt(vat)} disabled={zeroVat(category)} onChange={(e) => setVat(toNum(e.target.value))} />
            </div>
          </div>
          <p className="sub" style={{ marginTop: 8 }}>
            {zeroVat(category) ? "영세율·면세는 세액이 0원입니다." : "세액은 10%로 자동 계산됩니다. 증빙과 다르면 직접 고쳐 주세요."} 합계 {won(supply + vat)}
          </p>
          <label className="field-label" htmlFor="st">검토 상태</label>
          <select id="st" className="field" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            <option>검토 필요</option><option>확정</option>
          </select>
          <label className="field-label" htmlFor="mm">메모</label>
          <textarea id="mm" className="field" placeholder="거래 목적, 확인할 내용 등" value={memo} onChange={(e) => setMemo(e.target.value)} />
          {err && <p className="err" role="alert">{err}</p>}
          <button type="submit" className="btn green">{submitLabel}</button>
        </div>
      </div>
    </form>
  );
}
