"use client";
import { useStore } from "@/lib/store";

export default function DemoBar() {
  const { data, update, toast } = useStore();
  if (!data.isDemo) return null;
  return (
    <div className="demo-bar" role="note">
      <span>지금 보이는 거래는 가상 예시입니다.</span>
      <button
        onClick={() => {
          if (!confirm("예시 거래를 모두 지우고 빈 서랍으로 시작할까요?")) return;
          update((d) => ({ ...d, isDemo: false, transactions: [], checklist: {} }));
          toast("예시 거래를 지웠어요. 내 자료를 추가해 보세요.");
        }}
      >
        예시 지우고 시작
      </button>
    </div>
  );
}
