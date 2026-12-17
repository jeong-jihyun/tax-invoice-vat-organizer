"use client";
/** Gemini로 세금계산서·영수증 사진/PDF를 읽는다. 키는 이 기기(localStorage)에만 저장하고, 요청마다 앱 서버(/api/gemini)를 거쳐 Google로 보낸다(서버는 키를 저장하지 않음). */
import { getFile } from "./files";
import type { DocType } from "./types";

const KEY = "vatdrawer:gemini";
const CONSENT = "vatdrawer:gemini-consent";
const MODEL_CACHE = "vatdrawer:gemini-model";
/** 앱 서버(/api/gemini)를 거쳐 Google에 보낸다 */
function gfetch(path: string, key: string, body?: string) {
  return fetch("/api/gemini", {
    method: "POST",
    headers: { "x-goog-api-key": key, "x-gemini-path": path, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ?? "",
  }).catch(() => { throw new Error("인터넷 연결을 확인한 뒤 다시 시도해 주세요."); });
}

export const clearModel = () => { try { localStorage.removeItem(MODEL_CACHE); } catch { /* 무시 */ } };
export const getKey = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
export const setKey = (k: string) => { try { k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY); } catch { /* 무시 */ } };
export const hasConsent = () => { try { return localStorage.getItem(CONSENT) === "1"; } catch { return false; } };
export const giveConsent = () => { try { localStorage.setItem(CONSENT, "1"); } catch { /* 무시 */ } };
export const CONSENT_TEXT =
  "사진(또는 PDF)이 Google Gemini로 보내져 글자를 읽습니다.\n무료 키를 쓰면 보낸 내용이 Google 서비스 개선에 쓰일 수 있어요.\n주민등록번호 등 민감한 정보가 보이면 가린 뒤 올려 주세요.\n\n계속할까요?";

export interface OcrResult {
  docType: DocType;
  date: string | null;
  supplier: { name: string | null; bizNo: string | null };
  buyer: { name: string | null; bizNo: string | null };
  item: string | null;
  supply: number | null;
  vat: number | null;
  total: number | null;
}

const PROMPT = `이 이미지는 한국의 부가세 증빙(세금계산서, 카드 영수증, 현금영수증 등)입니다.
보이는 내용만 읽어서 아래 JSON 하나로만 답하세요. 추측하지 말고, 안 보이거나 확실하지 않으면 null로 두세요.
{
  "docType": "전자세금계산서" | "종이세금계산서" | "카드" | "현금영수증" | "기타",
  "date": "YYYY-MM-DD (세금계산서는 작성일자, 영수증은 거래일)",
  "supplier": { "name": "공급자(판매자·가맹점) 상호", "bizNo": "공급자 사업자등록번호 숫자 10자리" },
  "buyer": { "name": "공급받는자 상호", "bizNo": "공급받는자 사업자등록번호 숫자 10자리" },
  "item": "첫 품목명 (품목이 여러 개면 '첫품목 외 N건')",
  "supply": 공급가액 숫자,
  "vat": 세액 숫자,
  "total": 합계금액 숫자
}
금액은 쉼표 없는 정수로 쓰세요. "(발행예정)" 같은 표시는 무시하세요.`;

/** 쓸 수 있는 flash 모델 목록(최신 순). 키마다 다를 수 있어 목록 API로 확인 */
async function listModels(key: string): Promise<string[]> {
  const r = await gfetch("models?pageSize=1000", key);
  if (!r.ok) throw await apiError(r);
  const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const ver = (n: string) => parseFloat(n.match(/(\d+(\.\d+)?)/)?.[1] ?? "0");
  return (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => /flash/.test(n) && !/tts|image|live|audio|embed|thinking/.test(n))
    .sort((a, b) => Number(/preview|exp/.test(a)) - Number(/preview|exp/.test(b)) || Number(!/lite/.test(a)) - Number(!/lite/.test(b)) || ver(b) - ver(a));
}

async function apiError(r: Response) {
  let msg = "";
  try { msg = ((await r.json()) as { error?: { message?: string } }).error?.message ?? ""; } catch { /* 무시 */ }
  if (r.status === 400 && /API key/i.test(msg)) return new Error("Gemini 키가 올바르지 않아요. 설정에서 키를 다시 확인해 주세요.");
  if (r.status === 403) return new Error("이 키로는 Gemini를 쓸 수 없어요. 설정에서 키를 다시 확인해 주세요.");
  if (r.status === 503 || r.status === 500) return new Error("지금 Google AI에 사용자가 몰려 있어요. 여러 모델로 다시 시도했지만 실패했어요. 1~2분 뒤 다시 눌러 주세요.");
  if (r.status === 504) return new Error("AI가 너무 오래 걸려 끊겼어요. 다시 한 번 눌러 주세요.");
  if (r.status === 429) return new Error(`무료 사용 한도에 걸렸어요. 1분쯤 뒤에 다시 시도해 주세요. (${msg.slice(0, 120)})`);
  return new Error(`사진을 읽지 못했어요. (오류 ${r.status}) ${msg.slice(0, 160)}`);
}

const toB64 = (b: Blob) => new Promise<string>((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(",")[1] ?? "");
  fr.onerror = () => rej(fr.error);
  fr.readAsDataURL(b);
});

const num = (v: unknown) => {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : null;
};
const biz = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length === 10 ? d : null; };
const DOCS: DocType[] = ["전자세금계산서", "종이세금계산서", "카드", "현금영수증", "기타"];

/** Gemini 호출 공통: 모델 자동 전환·혼잡 재시도·설정 미지원 대응. JSON 문자열 응답을 돌려줌 */
async function generate(parts: unknown[], onStatus?: (msg: string) => void): Promise<string> {
  const key = getKey();
  if (!key) throw new Error("설정에서 Gemini 키를 먼저 넣어 주세요.");
  // 깊은 생각이 필요 없는 일이라 생각 단계를 최소로 (모델마다 지원 설정이 달라 차례로 시도)
  const CONFIGS: Record<string, unknown>[] = [
    { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "minimal" } },
    { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "low" } },
    { responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } },
    { responseMimeType: "application/json" },
    {},
  ];
  const make = (ci: number) => JSON.stringify({
    contents: [{ role: "user", parts }],
    ...(Object.keys(CONFIGS[ci]).length ? { generationConfig: CONFIGS[ci] } : {}),
  });
  const call = (model: string, ci: number) => gfetch(`models/${model}:generateContent`, key, make(ci));

  // 저장된 모델 → 기본 별칭 → 목록의 다른 flash 모델 순서로 시도
  let cached = ""; try { cached = localStorage.getItem(MODEL_CACHE) || ""; } catch { /* 무시 */ }
  const tried = new Set<string>();
  let queue = [cached, "gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-flash-latest"].filter(Boolean);
  let listed = false;
  let lastErr: Error | null = null;
  while (queue.length) {
    const model = queue.shift()!;
    if (tried.has(model)) continue;
    tried.add(model);
    let ci = 0;
    let r = await call(model, ci);
    // 혼잡(503)·일시 오류(500)·잠깐 한도(429)는 잠시 기다렸다 같은 모델로 두 번까지 다시
    for (let i = 0; i < 2 && [429, 500, 503].includes(r.status); i++) {
      onStatus?.(`Google AI가 바빠서 다시 시도하는 중… (${i + 1}/2)`);
      await new Promise((res) => setTimeout(res, 2500 * (i + 1)));
      r = await call(model, ci);
    }
    while (r.status === 400 && ci < CONFIGS.length - 1) { // 이 모델이 지원하지 않는 설정이면 하나씩 빼고 다시
      const m = await r.clone().text();
      if (/API key/i.test(m)) break;
      r = await call(model, ++ci);
    }
    if (r.ok) {
      const j = (await r.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[]; promptFeedback?: { blockReason?: string } };
      const text = j.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
      if (!text) { lastErr = new Error(`AI가 답을 주지 않았어요. (${j.promptFeedback?.blockReason ?? j.candidates?.[0]?.finishReason ?? "빈 응답"})`); continue; }
      try { localStorage.setItem(MODEL_CACHE, model); } catch { /* 무시 */ }
      return text;
    }
    lastErr = await apiError(r);
    if (r.status === 400 && /키가 올바르지/.test(lastErr.message)) throw lastErr;
    onStatus?.("다른 AI 모델로 시도하는 중…");
    if (!listed) { listed = true; try { queue = [...queue, ...(await listModels(key))]; } catch { /* 목록 실패는 무시 */ } }
    if (tried.size >= 6) break;
  }
  throw lastErr ?? new Error("AI 응답을 받지 못했어요.");
}

const parseJson = (text: string) => { const m = text.match(/\{[\s\S]*\}/); return JSON.parse(m ? m[0] : text) as Record<string, unknown>; };

export async function readReceipt(attId: string, onStatus?: (msg: string) => void): Promise<OcrResult> {
  if (!getKey()) throw new Error("설정에서 Gemini 키를 먼저 넣어 주세요.");
  const blob = await getFile(attId);
  if (!blob) throw new Error("첨부 파일을 찾을 수 없어요.");
  const mime = blob.type || "image/jpeg";
  if (!/^image\/|pdf/.test(mime)) throw new Error("사진(JPG·PNG)이나 PDF만 읽을 수 있어요.");
  const data = await toB64(blob);
  if (data.length > 4_000_000) throw new Error("파일이 너무 커요. 3MB 이하 사진이나 PDF로 다시 시도해 주세요.");
  const text = await generate([{ inline_data: { mime_type: mime, data } }, { text: PROMPT }], onStatus);
  let o: Record<string, unknown>;
  try {
    o = parseJson(text);
  } catch { throw new Error("사진에서 증빙 내용을 찾지 못했어요. 더 선명한 사진으로 다시 시도해 주세요."); }
  const sup = (o.supplier ?? {}) as Record<string, unknown>;
  const buy = (o.buyer ?? {}) as Record<string, unknown>;
  const date = typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : null;
  let supply = num(o.supply), vat = num(o.vat);
  const total = num(o.total);
  if (supply == null && total != null) { supply = vat != null ? total - vat : Math.round(total / 1.1); }
  if (vat == null && supply != null && total != null) vat = total - supply;
  return {
    docType: DOCS.includes(o.docType as DocType) ? (o.docType as DocType) : "기타",
    date,
    supplier: { name: (sup.name as string) || null, bizNo: biz(sup.bizNo) },
    buyer: { name: (buy.name as string) || null, bizNo: biz(buy.bizNo) },
    item: (o.item as string) || null,
    supply, vat, total,
  };
}

/** 키가 맞는지 가볍게 확인 */
export async function testKey(key: string) {
  const r = await gfetch("models?pageSize=1", key.trim());
  if (!r.ok) throw await apiError(r);
}

/* ---------- AI 메일 초안 ---------- */
export type MailKind = "세무사 자료 전달" | "거래처 증빙 요청" | "자유 작성";
export interface MailDraft { subject: string; body: string }

export async function draftMail(kind: MailKind, situation: string, context: string, onStatus?: (msg: string) => void): Promise<MailDraft> {
  const prompt = `당신은 한국 개인사업자의 업무 메일을 대신 써 주는 비서입니다.
메일 종류: ${kind}
사용자가 설명한 상황: ${situation || "(설명 없음)"}
앱에 정리된 자료(사실만 사용, 없는 내용을 지어내지 말 것):
${context}

규칙:
- 정중하고 간결한 한국어 업무 메일(존댓말). 본문은 인사 → 용건 → 필요한 정보 → 요청·기한(사용자가 말한 경우만) → 맺음말 순서.
- 금액·날짜·건수는 위 자료에 있는 값만 쓰고, 모르는 값(받는 사람 이름, 기한 등)은 [대괄호]로 비워 둘 것.
- 세무 판단을 단정하지 말고 "확인 부탁드립니다"처럼 요청형으로 쓸 것.
- 첨부가 있다고 자료에 적혀 있으면 본문에 첨부 안내 한 줄을 넣을 것.
- 서명은 자료의 상호로 끝낼 것.
아래 JSON 하나로만 답하세요: {"subject": "메일 제목", "body": "메일 본문(줄바꿈은 \\n)"}`;
  const text = await generate([{ text: prompt }], onStatus);
  let o: Record<string, unknown>;
  try { o = parseJson(text); } catch { throw new Error("메일 초안을 만들지 못했어요. 다시 시도해 주세요."); }
  const subject = String(o.subject ?? "").trim();
  const body = String(o.body ?? "").replace(/\\n/g, "\n").trim();
  if (!subject || !body) throw new Error("메일 초안을 만들지 못했어요. 다시 시도해 주세요.");
  return { subject, body };
}
