"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Mail, Pencil, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Category, Status } from "@/lib/types";
import { dot, total, won } from "@/lib/format";
import { StatusPills } from "@/components/TxItem";
import { AttachButton, AttachmentList } from "@/components/Attachments";
import { deleteFile } from "@/lib/files";

const BUY: Category[] = ["공제 후보", "불공제 후보"];
const SELL: Category[] = ["과세 매출", "영세율 매출", "면세"];

export default function Detail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, updateTx, deleteTx, toast, remember } = useStore();
  const t = data.transactions.find((x) => x.id === id);
  const [category, setCategory] = useState<Category>("공제 후보");
  const [status, setStatus] = useState<Status>("검토 필요");
  const [memo, setMemo] = useState("");

  useEffect(() => {
    if (t) { setCategory(t.category); setStatus(t.status); setMemo(t.memo); }
  }, [t?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!t) return (<><Link href="/transactions" className="text-btn"><ArrowLeft size={16} /> 거래 목록</Link><div className="empty">거래를 찾을 수 없습니다.</div></>);

  const save = () => {
    const changed = category !== t.category;
    updateTx(t.id, { category, status, memo: memo.trim(), flags: status === "확정" ? [] : t.flags, ...(changed ? { rule: "직접 선택" } : {}) });
    const learn = status === "확정" && t.kind === "매입";
    if (learn) remember(t.partner, category);
    toast(learn ? `저장했어요. 다음 '${t.partner}' 거래는 '${category}'(으)로 제안할게요.` : "검토 내용을 저장했어요.");
    router.back();
  };

  return (
    <>
      <button className="text-btn" onClick={() => router.back()}><ArrowLeft size={16} /> 뒤로</button>
      <h1 style={{ marginTop: 6 }}>{t.partner}</h1>
      <p className="sub">증빙 내용과 거래 목적을 확인해 주세요.</p>
      <div className="grid2">
        <div>
          <div className="card">
            <div className="kv"><span>거래일</span><b className="num">{dot(t.date)}</b></div>
            <div className="kv"><span>구분</span><b>{t.kind}</b></div>
            <div className="kv"><span>증빙 유형</span><b>{t.docType}</b></div>
            <div className="kv"><span>품목·내용</span><b>{t.item}</b></div>
            {t.bizNo && <div className="kv"><span>사업자등록번호</span><b className="num">{t.bizNo}</b></div>}
            <div className="kv"><span>공급가액</span><b className="num">{won(t.supply)}</b></div>
            <div className="kv"><span>세액</span><b className="num">{won(t.vat)}</b></div>
            <div className="kv"><span>합계</span><b className="num">{won(total(t))}</b></div>
            <div className="kv"><span>현재 상태</span><StatusPills t={t} /></div>
          </div>
          <div className="btn-row">
            <Link href={`/transactions/${t.id}/edit`} className="btn secondary"><Pencil size={16} /> 내용 수정</Link>
            <button className="btn danger" onClick={() => { if (confirm(`${t.partner} 거래를 삭제할까요? 되돌릴 수 없습니다.`)) { deleteTx(t.id); toast("거래를 삭제했어요."); router.replace("/transactions"); } }}><Trash2 size={16} /> 삭제</button>
          </div>
          {t.kind === "매입" && (t.docType === "기타" || t.flags?.includes("자료 대기")) && (
            <Link href={`/mail?kind=vendor&tx=${t.id}`} className="btn secondary"><Mail size={16} /> 거래처에 세금계산서 요청 메일 쓰기</Link>
          )}
          <div className="card">
            <p className="sub">증빙 사진·PDF {t.attachments?.length ? `${t.attachments.length}개` : "없음"}</p>
            <AttachmentList items={t.attachments ?? []} onRemove={(a) => { if (!confirm(`${a.name}을(를) 뺄까요?`)) return; deleteFile(a.id); updateTx(t.id, { attachments: (t.attachments ?? []).filter((x) => x.id !== a.id) }); }} />
            <AttachButton onAdd={(a) => { updateTx(t.id, { attachments: [...(t.attachments ?? []), ...a], flags: t.flags?.filter((f) => f !== "자료 대기") }); toast("증빙을 붙였어요."); }} />
          </div>
          <div className="card">
            <p className="sub">자동 제안 근거 {t.rule && <span className="rule-tag">{t.rule}</span>}</p>
            <p style={{ fontSize: 14, lineHeight: 1.6, margin: "6px 0 0", fontWeight: 600 }}>{t.reason}</p>
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="cat">분류</label>
          <select id="cat" className="field" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {(t.kind === "매입" ? BUY : SELL).map((c) => <option key={c}>{c}</option>)}
          </select>
          <label className="field-label" htmlFor="st">검토 상태</label>
          <select id="st" className="field" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            <option>검토 필요</option>
            <option>확정</option>
          </select>
          <label className="field-label" htmlFor="memo">검토 메모</label>
          <textarea id="memo" className="field" placeholder="판단 근거나 확인할 내용을 입력" value={memo} onChange={(e) => setMemo(e.target.value)} />
          <button className="btn green" onClick={save}>검토 내용 저장</button>
          <div className="notice">자동 분류는 참고 후보입니다. 공제 여부는 증빙과 거래 목적을 확인한 뒤 직접 결정해 주세요.</div>
        </div>
      </div>
    </>
  );
}
