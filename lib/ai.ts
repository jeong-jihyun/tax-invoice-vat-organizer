"use client";
/** Gemini로 세금계산서·영수증 사진/PDF를 읽는다. API 키는 이 기기(localStorage)에만 저장하고 브라우저에서 Google로 직접 보낸다. */
import { getFile } from "./files";
import type { DocType } from "./types";

const KEY = "vatdrawer:gemini";
const CONSENT = "vatdrawer:gemini-consent";
const MODEL_CACHE = "vatdrawer:gemini-model";
const API = "https://generativelanguage.googleapis.com/v1beta";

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

async function pickModel(key: string, refresh = false): Promise<string> {
  if (!refresh) {
    try { const m = localStorage.getItem(MODEL_CACHE); if (m) return m; } catch { /* 무시 */ }
    return "gemini-flash-latest";
  }
  const r = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
  if (!r.ok) throw await apiError(r);
  const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const names = (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => /flash/.test(n) && !/lite|tts|image|live|audio|embed|preview|exp/.test(n));
  const best = names.sort((a, b) => (parseFloat(b.match(/(\d+(\.\d+)?)/)?.[1] ?? "0") - parseFloat(a.match(/(\d+(\.\d+)?)/)?.[1] ?? "0")))[0];
  if (!best) throw new Error("이 키로 쓸 수 있는 Gemini 모델을 찾지 못했어요.");
  try { localStorage.setItem(MODEL_CACHE, best); } catch { /* 무시 */ }
  return best;
}

async function apiError(r: Response) {
  let msg = "";
  try { msg = ((await r.json()) as { error?: { message?: string } }).error?.message ?? ""; } catch { /* 무시 */ }
  if (r.status === 400 && /API key/i.test(msg)) return new Error("Gemini 키가 올바르지 않아요. 설정에서 키를 다시 확인해 주세요.");
  if (r.status === 403) return new Error("이 키로는 Gemini를 쓸 수 없어요. 설정에서 키를 다시 확인해 주세요.");
  if (r.status === 429) return new Error("무료 사용 한도에 걸렸어요. 1분쯤 뒤에 다시 시도해 주세요.");
  return new Error(`사진을 읽지 못했어요. (${r.status}) ${msg.slice(0, 80)}`);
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

export async function readReceipt(attId: string): Promise<OcrResult> {
  const key = getKey();
  if (!key) throw new Error("설정에서 Gemini 키를 먼저 넣어 주세요.");
  const blob = await getFile(attId);
  if (!blob) throw new Error("첨부 파일을 찾을 수 없어요.");
  const mime = blob.type || "image/jpeg";
  if (!/^image\/|pdf/.test(mime)) throw new Error("사진(JPG·PNG)이나 PDF만 읽을 수 있어요.");
  const body = JSON.stringify({
    contents: [{ parts: [{ inline_data: { mime_type: mime, data: await toB64(blob) } }, { text: PROMPT }] }],
    generationConfig: { responseMimeType: "application/json" },
  });
  const call = (model: string) => fetch(`${API}/models/${model}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body,
  });
  let r = await call(await pickModel(key));
  if (r.status === 404) r = await call(await pickModel(key, true)); // 모델 이름이 바뀐 경우 목록에서 다시 고름
  if (!r.ok) throw await apiError(r);
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let o: Record<string, unknown>;
  try { o = JSON.parse(text.replace(/^```(json)?|```$/g, "").trim()); } catch { throw new Error("사진에서 증빙 내용을 찾지 못했어요. 더 선명한 사진으로 다시 시도해 주세요."); }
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
  const r = await fetch(`${API}/models?pageSize=1`, { headers: { "x-goog-api-key": key.trim() } });
  if (!r.ok) throw await apiError(r);
}
