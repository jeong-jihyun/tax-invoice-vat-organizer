"use client";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useStore } from "@/lib/store";
import TxForm from "@/components/TxForm";

export default function EditTx() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, updateTx, toast } = useStore();
  const t = data.transactions.find((x) => x.id === id);
  if (!t) return <div className="empty">거래를 찾을 수 없습니다.</div>;
  return (
    <>
      <button className="text-btn" onClick={() => router.back()}><ArrowLeft size={16} /> 뒤로</button>
      <h1 style={{ marginTop: 6 }}>거래 수정</h1>
      <p className="sub">{t.partner} 거래의 내용을 고쳐요.</p>
      <TxForm initial={t} submitLabel="수정 저장" onSubmit={(v) => { updateTx(t.id, v); toast("수정 내용을 저장했어요."); router.back(); }} />
    </>
  );
}
