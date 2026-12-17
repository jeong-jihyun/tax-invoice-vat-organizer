"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, ListOrdered, ClipboardCheck, FileText, Settings, Upload, Archive, Mail } from "lucide-react";
import { useStore } from "@/lib/store";
import { periodLabel } from "@/lib/format";

const NAV = [
  { href: "/", label: "홈", Icon: House },
  { href: "/transactions", label: "거래", Icon: ListOrdered },
  { href: "/review", label: "검토", Icon: ClipboardCheck },
  { href: "/filing", label: "신고 준비", Icon: FileText },
  { href: "/settings", label: "설정", Icon: Settings },
];

function Brand() {
  return (
    <span className="brand">
      <span className="mark"><Archive size={17} strokeWidth={2.4} /></span>부가세서랍
    </span>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data, ready, toastMsg } = useStore();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className="shell">
      <header className="top">
        <Link href="/" aria-label="홈으로"><Brand /></Link>
        <span />
        <Link href="/settings" className="period-chip" aria-label="과세기간 변경">
          {periodLabel(data.period)} · {data.business.taxType}
        </Link>
      </header>
      <nav className="nav" aria-label="주 메뉴">
        <Link href="/" className="side-brand" aria-label="홈으로"><Brand /></Link>
        {NAV.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className={isActive(href) ? "active" : ""} aria-current={isActive(href) ? "page" : undefined}>
            <Icon size={20} strokeWidth={isActive(href) ? 2.5 : 2} />
            {label}
          </Link>
        ))}
        <Link href="/upload" className={"side-only " + (isActive("/upload") ? "active" : "")}>
          <Upload size={20} />자료 추가
        </Link>
        <Link href="/mail" className={"side-only " + (isActive("/mail") ? "active" : "")}>
          <Mail size={20} />AI 메일 쓰기
        </Link>
        <p className="side-foot">자료는 이 기기(브라우저)에만 저장됩니다. 세무 자문·신고 대행 서비스가 아닙니다.</p>
      </nav>
      <main className="main">
        <div className="content">{ready ? children : <p className="sub">불러오는 중…</p>}</div>
      </main>
      <div className={"toast" + (toastMsg ? " show" : "")} role="status" aria-live="polite">{toastMsg}</div>
    </div>
  );
}
