"use client";
import type { Attachment } from "./types";

/** 증빙 사진·PDF를 이 기기의 IndexedDB에 저장 (서버 전송 없음) */
const DB = "vatdrawer-files";
const STORE = "files";
const MAX = 10 * 1024 * 1024;

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/** 큰 사진은 긴 변 2000px JPEG로 줄여 저장 공간을 아낌 */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size < 1.2 * 1024 * 1024 || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const out: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

export async function saveFile(file: File): Promise<Attachment> {
  const blob = await shrink(file);
  if (blob.size > MAX) throw new Error(`${file.name}: 10MB를 넘는 파일은 넣을 수 없어요.`);
  const id = crypto.randomUUID();
  await tx("readwrite", (s) => s.put(blob, id));
  return { id, name: file.name, type: blob.type || file.type, size: blob.size };
}
export const getFile = (id: string) => tx<Blob | undefined>("readonly", (s) => s.get(id));
export const deleteFile = (id: string) => tx("readwrite", (s) => s.delete(id)).catch(() => undefined);

export async function openFile(id: string) {
  const b = await getFile(id);
  if (!b) return false;
  const url = URL.createObjectURL(b);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

/** 백업 복원용: 파일을 정해진 키로 저장 */
export const putFileWithId = (id: string, blob: Blob) => tx("readwrite", (s) => s.put(blob, id));
/** 백업 복원용: 첨부 저장소 비우기 */
export const clearFiles = () => tx("readwrite", (s) => s.clear());
