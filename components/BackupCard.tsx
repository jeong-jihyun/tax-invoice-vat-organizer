"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { lastBackup, makeBackup, readBackup, restoreBackup } from "@/lib/backup";
import { saveBlob } from "@/lib/exportXlsx";

export default function BackupCard() {
  const { data, update, toast } = useStore();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [last, setLast] = useState(0);
  const [usage, setUsage] = useState("");
  const atts = data.transactions.reduce((a, t) => a + (t.attachments?.length ?? 0), 0);

  useEffect(() => {
    setLast(lastBackup());
    navigator.storage?.estimate?.().then((e) => { if (e.usage != null) setUsage(`${(e.usage / 1024 / 1024).toFixed(1)}MB 사용 중`); }).catch(() => undefined);
  }, []);

  return (
    <div className="card" id="backup">
      <b style={{ fontSize: 15 }}>백업·복원</b>
      <p className="sub" style={{ marginTop: 4 }}>자료는 이 기기에만 있어요. 브라우저 기록을 지우거나 기기를 바꾸면 사라지니, 백업 파일을 받아 안전한 곳(내 드라이브·메일 등)에 보관해 주세요.</p>
      <div className="kv"><span>마지막 백업</span><b>{last ? new Date(last).toLocaleString("ko-KR", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "아직 없음"}</b></div>
      <div className="kv"><span>담기는 것</span><b>거래 {data.transactions.length}건 · 첨부 {atts}개 · 메일 이력 {data.mailHistory?.length ?? 0}개 · 설정</b></div>
      {usage && <div className="kv"><span>이 기기 저장 공간</span><b>{usage}</b></div>}
      <button className="btn green" disabled={!!busy} onClick={async () => {
        setBusy("백업 파일 만드는 중…");
        try {
          const r = await makeBackup(data);
          saveBlob(r.blob, r.name);
          setLast(lastBackup());
          toast(r.missing ? `백업했어요. 첨부 ${r.missing}개는 기기에서 찾을 수 없어 빠졌어요.` : `백업 파일을 내려받았어요. (첨부 ${r.files}개 포함)`);
        } catch { toast("백업 파일을 만들지 못했어요. 다시 시도해 주세요."); }
        finally { setBusy(""); }
      }}><Download size={18} /> {busy || "백업 파일 내려받기"}</button>
      <button className="btn secondary" disabled={!!busy} onClick={() => ref.current?.click()}><Upload size={18} /> 백업 파일로 되돌리기</button>
      <input ref={ref} type="file" hidden accept=".json,application/json" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        try {
          const b = await readBackup(f);
          const when = new Date(b.createdAt).toLocaleString("ko-KR");
          if (!confirm(`${when}에 만든 백업이에요.\n거래 ${b.data.transactions.length}건 · 첨부 ${b.files.length}개\n\n지금 이 기기의 자료를 모두 이 백업으로 바꿀까요? 되돌릴 수 없어요.`)) return;
          setBusy("되돌리는 중…");
          const d = await restoreBackup(b);
          update(() => d);
          toast(`백업으로 되돌렸어요. 거래 ${d.transactions.length}건`);
        } catch (err) { toast((err as Error).message || "되돌리지 못했어요."); }
        finally { setBusy(""); }
      }} />
      <p className="sub" style={{ marginTop: 10 }}>Gemini 키는 보안을 위해 백업에 넣지 않아요. 새 기기에서는 설정에서 다시 넣어 주세요.</p>
    </div>
  );
}
