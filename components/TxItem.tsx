"use client";
import Link from "next/link";
import { Receipt, CreditCard, FileText, Banknote, ArrowDownLeft } from "lucide-react";
import type { Transaction } from "@/lib/types";
import { dot, total, won } from "@/lib/format";

export function TxIcon({ t }: { t: Transaction }) {
  const Icon = t.kind === "매출" ? ArrowDownLeft : t.docType === "카드" ? CreditCard : t.docType === "현금영수증" ? Banknote : t.docType === "기타" ? Receipt : FileText;
  return <span className={"avatar" + (t.kind === "매출" ? " sale" : "")}><Icon size={19} /></span>;
}

export function StatusPills({ t }: { t: Transaction }) {
  return (
    <span className="pills">
      <span className={"pill " + (t.status === "확정" ? "ok" : "")}>{t.status}</span>
      <span className="pill gray">{t.category}</span>
      {t.flags?.map((f) => <span key={f} className="pill red">{f}</span>)}
    </span>
  );
}

export default function TxItem({ t, showReason }: { t: Transaction; showReason?: boolean }) {
  return (
    <Link href={`/transactions/${t.id}`} className="item">
      <TxIcon t={t} />
      <span className="item-main">
        <b className="ellipsis">{t.partner}</b>
        <small className="ellipsis">{showReason ? t.reason : `${dot(t.date)} · ${t.docType} · ${t.item}`}</small>
        {!showReason && <StatusPills t={t} />}
      </span>
      <span className="money num">
        {won(total(t))}
        <small>{t.kind}</small>
      </span>
    </Link>
  );
}
