"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import type { Attachment } from "@/lib/types";
import { getFile, openFile, saveFile } from "@/lib/files";
import { useStore } from "@/lib/store";

function Thumb({ a }: { a: Attachment }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!a.type.startsWith("image/")) return;
    let u = "";
    getFile(a.id).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [a.id, a.type]);
  return url ? <img src={url} alt="" className="thumb" /> : <span className="avatar">{a.type.includes("pdf") ? <FileText size={18} /> : <Paperclip size={18} />}</span>;
}

export function AttachmentList({ items, onRemove }: { items: Attachment[]; onRemove?: (a: Attachment) => void }) {
  const { toast } = useStore();
  if (!items.length) return null;
  return (
    <div>
      {items.map((a) => (
        <div className="item" key={a.id}>
          <button type="button" className="att-open" onClick={async () => { if (!(await openFile(a.id))) toast("파일을 찾을 수 없어요. 브라우저 기록이 지워졌을 수 있어요."); }}>
            <Thumb a={a} />
            <span className="item-main"><b className="ellipsis">{a.name}</b><small>{(a.size / 1024).toFixed(0)} KB · 눌러서 보기</small></span>
          </button>
          {onRemove && <button type="button" className="icon-btn" aria-label={`${a.name} 빼기`} onClick={() => onRemove(a)}><X size={18} /></button>}
        </div>
      ))}
    </div>
  );
}

export function AttachButton({ onAdd, label = "사진·PDF 붙이기" }: { onAdd: (a: Attachment[]) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const { toast } = useStore();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className="btn secondary" disabled={busy} onClick={() => ref.current?.click()}><Paperclip size={17} /> {busy ? "저장 중…" : label}</button>
      <input ref={ref} type="file" hidden multiple accept="image/*,.pdf,application/pdf" onChange={async (e) => {
        const files = [...(e.target.files || [])];
        e.target.value = "";
        if (!files.length) return;
        setBusy(true);
        const out: Attachment[] = [];
        for (const f of files) {
          try { out.push(await saveFile(f)); } catch (err) { toast((err as Error).message || "파일을 저장하지 못했어요."); }
        }
        setBusy(false);
        if (out.length) onAdd(out);
      }} />
    </>
  );
}
