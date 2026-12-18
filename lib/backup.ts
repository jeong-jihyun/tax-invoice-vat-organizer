"use client";
/** 백업·복원: 거래·설정·거래처 기억·메일 이력 + 첨부 사진/PDF를 JSON 파일 하나로. Gemini 키는 보안상 넣지 않음 */
import type { AppData } from "./types";
import { getFile, putFileWithId, clearFiles } from "./files";
import { today } from "./format";

const MARK = "vatdrawer-backup";
const LAST = "vatdrawer:last-backup";

interface BackupFile {
  kind: typeof MARK;
  version: 1;
  createdAt: string;
  data: AppData;
  files: { id: string; type: string; b64: string }[];
}

const toB64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",")[1] ?? "");
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});
const fromB64 = (b64: string, type: string) => {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type });
};

export const lastBackup = () => { try { return Number(localStorage.getItem(LAST) || 0); } catch { return 0; } };

export async function makeBackup(data: AppData): Promise<{ blob: Blob; name: string; files: number; missing: number }> {
  const atts = data.transactions.flatMap((t) => t.attachments ?? []);
  const files: BackupFile["files"] = [];
  let missing = 0;
  for (const a of atts) {
    const b = await getFile(a.id).catch(() => undefined);
    if (b) files.push({ id: a.id, type: b.type || a.type, b64: await toB64(b) });
    else missing++;
  }
  const body: BackupFile = { kind: MARK, version: 1, createdAt: new Date().toISOString(), data, files };
  try { localStorage.setItem(LAST, String(Date.now())); } catch { /* 무시 */ }
  return { blob: new Blob([JSON.stringify(body)], { type: "application/json" }), name: `부가세서랍_백업_${today().replaceAll("-", "")}.json`, files: files.length, missing };
}

export async function readBackup(file: File): Promise<BackupFile> {
  let o: BackupFile;
  try { o = JSON.parse(await file.text()); } catch { throw new Error("백업 파일을 읽지 못했어요. 부가세서랍에서 받은 .json 파일인지 확인해 주세요."); }
  if (o?.kind !== MARK || o.version !== 1 || !o.data || !Array.isArray(o.data.transactions)) throw new Error("부가세서랍 백업 파일이 아니에요.");
  return o;
}

/** 지금 자료를 백업 내용으로 바꿈 (첨부 포함) */
export async function restoreBackup(o: BackupFile): Promise<AppData> {
  await clearFiles();
  for (const f of o.files) await putFileWithId(f.id, fromB64(f.b64, f.type));
  return o.data;
}
