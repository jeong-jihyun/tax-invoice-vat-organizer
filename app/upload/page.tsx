"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, FileUp } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Attachment, Category, DocType, Kind } from "@/lib/types";
import { autoMap, convert, FIELD_LABEL, findHeader, readTable, sampleCsv, type Field, type Mapping } from "@/lib/importer";
import { dot, inPeriod, periodLabel, won } from "@/lib/format";
import { AttachButton, AttachmentList } from "@/components/Attachments";
import { deleteFile } from "@/lib/files";
import { CONSENT_TEXT, getKey, giveConsent, hasConsent } from "@/lib/ai";

const SOURCES: { label: string; kind: Kind; docType: DocType }[] = [
  { label: "홈택스 매입 전자세금계산서", kind: "매입", docType: "전자세금계산서" },
  { label: "홈택스 매출 전자세금계산서", kind: "매출", docType: "전자세금계산서" },
  { label: "사업용 카드 사용 내역 (매입)", kind: "매입", docType: "카드" },
  { label: "현금영수증 매입 내역", kind: "매입", docType: "현금영수증" },
  { label: "카드 매출 내역", kind: "매출", docType: "카드" },
  { label: "현금영수증 매출 내역", kind: "매출", docType: "현금영수증" },
  { label: "기타 매입 자료", kind: "매입", docType: "기타" },
];
const FIELDS: Field[] = ["date", "partner", "bizNo", "item", "total", "supply", "vat"];

type Result = { added: number; skipped: number; flagged: number; bad: number; other: number };

function ExcelImport() {
  const { data, addMany } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState(0);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [hIdx, setHIdx] = useState(-1);
  const [map, setMap] = useState<Mapping | null>(null);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const s = SOURCES[src];

  const load = async (f: File) => {
    setErr(""); setResult(null); setFileName(f.name);
    try {
      const r = await readTable(f);
      const h = findHeader(r);
      if (h < 0) { setRows([]); setMap(null); return setErr("표의 제목 줄(거래일·금액 등)을 찾지 못했어요. 첫 줄에 칸 이름이 있는지 확인해 주세요."); }
      setRows(r); setHIdx(h); setMap(autoMap(r[h], s.kind));
    } catch (e) {
      setRows([]); setMap(null); setErr((e as Error).message || "파일을 읽지 못했어요.");
    }
  };

  const conv = useMemo(() => (map && hIdx >= 0 ? convert(rows, hIdx, map) : { ok: [], bad: 0 }), [rows, hIdx, map]);
  const header = hIdx >= 0 ? rows[hIdx] : [];
  const sumTotal = conv.ok.reduce((a, r) => a + r.supply + r.vat, 0);
  const otherPeriod = conv.ok.filter((r) => !inPeriod({ date: r.date } as never, data.period)).length;

  const run = () => {
    const cat: Category = s.kind === "매입" ? "공제 후보" : "과세 매출";
    const res = addMany(conv.ok.map((r) => ({
      ...r, kind: s.kind, docType: s.docType, category: cat, status: "검토 필요" as const, memo: "", source: fileName,
      reason: s.kind === "매출" && r.vat === 0 ? "세액이 0원이에요. 영세율·면세 매출인지 확인해 주세요." : `${fileName}에서 불러온 거래예요. 거래 목적을 확인하고 분류해 주세요.`,
    })));
    setResult({ ...res, bad: conv.bad, other: otherPeriod });
    setRows([]); setMap(null); setFileName("");
  };

  return (
    <div className="grid2">
      <div className="card">
        <p className="steps-title"><i>1</i>어떤 자료인가요?</p>
        <select className="field" aria-label="자료 종류" value={src} onChange={(e) => { const i = +e.target.value; setSrc(i); if (hIdx >= 0 && rows.length) setMap(autoMap(rows[hIdx], SOURCES[i].kind)); }}>
          {SOURCES.map((x, i) => <option key={x.label} value={i}>{x.label}</option>)}
        </select>
        <p className="steps-title" style={{ marginTop: 20 }}><i>2</i>파일을 고르세요</p>
        <button type="button" className="filebox" style={{ width: "100%", cursor: "pointer" }} onClick={() => fileRef.current?.click()}>
          <FileSpreadsheet size={28} />
          <b style={{ display: "block", marginTop: 8 }}>{fileName || "엑셀·CSV 파일 선택"}</b>
          <span className="sub">XLSX, CSV, 홈택스 XLS · 파일은 이 기기 안에서만 읽어요</span>
        </button>
        <input ref={fileRef} type="file" hidden accept=".xlsx,.xls,.csv,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) load(f); }} />
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="link-btn" onClick={() => {
          const url = URL.createObjectURL(new Blob([sampleCsv()], { type: "text/csv" }));
          const a = document.createElement("a"); a.href = url; a.download = "부가세서랍_불러오기_양식.csv"; a.click(); URL.revokeObjectURL(url);
        }}>연습용 CSV 양식 내려받기</button>

        {result && (
          <div className="card" style={{ boxShadow: "none", background: "var(--mint)", borderColor: "#cbe7dc" }}>
            <b style={{ color: "var(--green)" }}>불러오기를 마쳤어요</b>
            <div className="result">
              <div className="metric"><b className="num">{result.added}</b><span>새로 등록</span></div>
              <div className="metric"><b className="num">{result.skipped}</b><span>이미 있어 건너뜀</span></div>
              <div className="metric"><b className="num">{result.flagged}</b><span>중복 의심 표시</span></div>
              <div className="metric"><b className="num">{result.bad}</b><span>읽지 못한 줄</span></div>
            </div>
            {result.other > 0 && <p className="sub" style={{ marginTop: 10 }}>{result.other}건은 {periodLabel(data.period)}이 아닌 거래예요. 설정에서 과세기간을 바꾸면 보여요.</p>}
            <div className="btn-row">
              <Link href="/transactions" className="btn secondary">거래 보기</Link>
              <Link href="/review" className="btn green">검토하러 가기</Link>
            </div>
          </div>
        )}
      </div>

      <div>
        {map ? (
          <div className="card">
            <p className="steps-title"><i>3</i>칸 연결을 확인하세요</p>
            <p className="sub">칸 이름을 보고 자동으로 연결했어요. 틀린 곳만 고쳐 주세요. 공급가액이 없으면 합계에서 10%로 나눠요.</p>
            <div className="map-grid">
              {FIELDS.map((f) => (
                <div key={f}>
                  <label className="field-label" htmlFor={"m-" + f}>{FIELD_LABEL[f]}</label>
                  <select id={"m-" + f} className="field" value={map[f]} onChange={(e) => setMap({ ...map, [f]: +e.target.value })}>
                    <option value={-1}>사용 안 함</option>
                    {header.map((h, i) => <option key={i} value={i}>{h || `${i + 1}번째 칸`}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <p className="steps-title" style={{ marginTop: 20 }}><i>4</i>미리보기</p>
            <p className="sub num">읽은 거래 {conv.ok.length}건 · 합계 {won(sumTotal)}{conv.bad ? ` · 읽지 못한 줄 ${conv.bad}개` : ""}{otherPeriod ? ` · 다른 과세기간 ${otherPeriod}건` : ""}</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>거래일</th><th>거래처</th><th>품목</th><th className="r">공급가액</th><th className="r">세액</th></tr></thead>
                <tbody>
                  {conv.ok.slice(0, 6).map((r, i) => (
                    <tr key={i}><td className="num">{dot(r.date)}</td><td>{r.partner}</td><td>{r.item}</td><td className="r num">{won(r.supply)}</td><td className="r num">{won(r.vat)}</td></tr>
                  ))}
                  {!conv.ok.length && <tr><td colSpan={5} className="empty">거래일과 금액 칸을 연결해 주세요.</td></tr>}
                </tbody>
              </table>
            </div>
            <button className="btn green" disabled={!conv.ok.length} onClick={run}>{conv.ok.length}건 {s.kind} 거래로 불러오기</button>
          </div>
        ) : (
          <div className="notice" style={{ marginTop: 0 }}>
            <b>홈택스 자료 받는 곳</b><br />
            · 전자세금계산서: 홈택스 → 조회/발급 → 전자세금계산서 → 목록조회 → 엑셀 내려받기<br />
            · 카드: 카드사 홈페이지의 이용내역 엑셀, 또는 홈택스 사업용신용카드 사용내역<br />
            · 현금영수증: 홈택스 → 현금영수증 → 매입/매출 내역 조회<br />
            같은 파일을 두 번 넣어도 이미 있는 거래는 건너뛰어요.
          </div>
        )}
      </div>
    </div>
  );
}

function PhotoAttach() {
  const { periodTx, updateTx, toast } = useStore();
  const router = useRouter();
  const [atts, setAtts] = useState<Attachment[]>([]);
  const [target, setTarget] = useState("");
  const options = [...periodTx].sort((a, b) => Number(!!b.flags?.includes("자료 대기")) - Number(!!a.flags?.includes("자료 대기")));

  return (
    <div className="grid2">
      <div className="card">
        <p className="steps-title"><i>1</i>영수증 사진이나 PDF를 고르세요</p>
        <p className="sub">휴대폰에서는 바로 촬영할 수도 있어요. 큰 사진은 자동으로 줄여서 저장해요.</p>
        <AttachmentList items={atts} onRemove={(a) => { deleteFile(a.id); setAtts((x) => x.filter((y) => y.id !== a.id)); }} />
        <AttachButton label={atts.length ? "더 고르기" : "사진·PDF 고르기"} onAdd={(a) => setAtts((x) => [...x, ...a])} />
      </div>
      <div className="card">
        <p className="steps-title"><i>2</i>어디에 붙일까요?</p>
        <button className="btn green" disabled={!atts.length} onClick={() => {
          if (getKey() && !hasConsent()) { if (!confirm(CONSENT_TEXT)) return; giveConsent(); }
          sessionStorage.setItem("vatdrawer:pendingAtt", JSON.stringify(atts));
          router.push("/transactions/new");
        }}>{getKey() ? "사진 읽어서 새 거래로 등록" : "새 거래로 입력하기"}</button>
        {!getKey() && <p className="sub" style={{ marginTop: 8 }}>사진 속 날짜·금액을 자동으로 읽으려면 <Link href="/settings#ai" className="link-btn" style={{ minHeight: 0 }}>설정에서 Gemini 키</Link>를 넣어 주세요.</p>}
        <label className="field-label" htmlFor="tg">또는 이미 있는 거래에 붙이기</label>
        <select id="tg" className="field" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">거래 선택</option>
          {options.map((t) => <option key={t.id} value={t.id}>{t.flags?.includes("자료 대기") ? "[자료 대기] " : ""}{dot(t.date)} {t.partner} {won(t.supply + t.vat)}</option>)}
        </select>
        <button className="btn secondary" disabled={!atts.length || !target} onClick={() => {
          const t = periodTx.find((x) => x.id === target);
          if (!t) return;
          updateTx(t.id, { attachments: [...(t.attachments ?? []), ...atts], flags: t.flags?.filter((f) => f !== "자료 대기") });
          toast(`${t.partner} 거래에 ${atts.length}개를 붙였어요.`);
          setAtts([]); setTarget("");
        }}>선택한 거래에 붙이기</button>
        <div className="notice">사진은 이 기기에 저장돼요. 자동 읽기를 쓸 때만 해당 사진이 Google Gemini로 보내집니다. 사진이 여러 장이면 첫 번째 사진을 읽어요.</div>
      </div>
    </div>
  );
}

export default function Upload() {
  const [tab, setTab] = useState<"excel" | "photo">("excel");
  const { data } = useStore();
  return (
    <>
      <div className="head-row">
        <div>
          <p className="eyebrow">{periodLabel(data.period)}</p>
          <h1>증빙 자료 추가</h1>
        </div>
        <Link href="/transactions/new" className="btn-sm">직접 입력</Link>
      </div>
      <p className="sub">홈택스·카드사 파일을 불러오거나, 영수증 사진·PDF를 거래에 붙여요.</p>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "excel"} className={tab === "excel" ? "on" : ""} onClick={() => setTab("excel")}>엑셀·CSV 불러오기</button>
        <button role="tab" aria-selected={tab === "photo"} className={tab === "photo" ? "on" : ""} onClick={() => setTab("photo")}>사진·PDF 붙이기</button>
      </div>
      <div style={{ marginTop: 4 }}>{tab === "excel" ? <ExcelImport /> : <PhotoAttach />}</div>
    </>
  );
}

