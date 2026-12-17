"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useStore } from "@/lib/store";
import { inPeriod, periodLabel, periodOf } from "@/lib/format";
import TxForm from "@/components/TxForm";
import { useState } from "react";
import type { Attachment } from "@/lib/types";

export default function NewTx() {
  const router = useRouter();
  const { data, addTx, toast } = useStore();
  const [pending] = useState<Attachment[]>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem("vatdrawer:pendingAtt") || "[]");
      sessionStorage.removeItem("vatdrawer:pendingAtt");
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  });
  return (
    <>
      <button className="text-btn" onClick={() => router.back()}><ArrowLeft size={16} /> 뒤로</button>
      <h1 style={{ marginTop: 6 }}>거래 직접 입력</h1>
      <p className="sub">증빙을 보며 한 건씩 입력해요. 입력한 거래는 이 기기에 저장됩니다.</p>
      <TxForm initialAttachments={pending} submitLabel="거래 저장" onSubmit={(t) => {
        addTx(t);
        const other = !inPeriod({ ...t, id: "", createdAt: 0, updatedAt: 0 }, data.period);
        toast(other ? `저장했어요. ${periodLabel(periodOf(t.date))} 거래라 설정에서 과세기간을 바꾸면 보여요.` : "거래를 저장했어요.");
        router.push("/transactions");
      }} />
    </>
  );
}
