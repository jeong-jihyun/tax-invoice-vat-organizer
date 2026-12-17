import type { AppData, Transaction } from "./types";
import type { MailKind, MailDraft } from "./ai";
import { dot, periodLabel, won } from "./format";
import { summarize } from "./summary";

/** AI에게 넘길 '앱에 정리된 사실' 문장 (지어내지 않도록 사실만) */
export function buildContext(kind: MailKind, data: AppData, periodTx: Transaction[], tx?: Transaction, attach?: boolean) {
  const b = data.business;
  const lines = [`보내는 사람: ${b.name} (사업자등록번호 ${b.bizNo}, ${b.taxType})`];
  if (kind === "거래처 증빙 요청" && tx) {
    lines.push(
      `요청할 거래: ${dot(tx.date)} ${tx.partner} / ${tx.item} / 합계 ${won(tx.supply + tx.vat)} (공급가액 ${won(tx.supply)}, 세액 ${won(tx.vat)})`,
      `현재 받은 증빙: ${tx.docType}${tx.attachments?.length ? " (사진 있음)" : " (증빙 없음)"}`,
      `요청 내용: 위 거래의 (전자)세금계산서 발급. 공급받는 자 정보는 보내는 사람의 상호·사업자등록번호`,
    );
  } else {
    const s = summarize(periodTx);
    lines.push(
      `과세기간: ${periodLabel(data.period)}`,
      `거래 ${s.counts.total}건 중 확정 ${s.counts.total - s.counts.pending}건, 검토 필요 ${s.counts.pending}건(중복 의심 ${s.counts.dup}, 증빙 대기 ${s.counts.wait})`,
      `확정 거래 기준: 매출세액 ${won(s.salesVat)}, 공제 매입세액 ${won(s.buyVat)}, 단순 차액 ${won(s.diff)} (참고용, 실제 납부세액 아님)`,
    );
    const non = periodTx.filter((t) => t.kind === "매입" && t.category === "불공제 후보").slice(0, 5);
    if (non.length) lines.push(`불공제 후보: ${non.map((t) => `${t.partner} ${won(t.vat)}(${t.rule ?? "확인 필요"})`).join(", ")}`);
    const pend = periodTx.filter((t) => t.status === "검토 필요").slice(0, 5);
    if (pend.length && kind === "세무사 자료 전달") lines.push(`판단이 어려운 거래: ${pend.map((t) => `${dot(t.date)} ${t.partner} ${won(t.supply + t.vat)}`).join(", ")}`);
    if (attach) lines.push("첨부: 신고 준비 엑셀 파일(요약·전체 거래·검토 필요 시트)");
  }
  return lines.join("\n");
}

/** AI 키가 없을 때 쓰는 기본 문장 */
export function templateDraft(kind: MailKind, situation: string, data: AppData, periodTx: Transaction[], tx?: Transaction, attach?: boolean): MailDraft {
  const b = data.business;
  if (kind === "거래처 증빙 요청" && tx) {
    return {
      subject: `[세금계산서 발급 요청] ${dot(tx.date)} ${tx.item} 거래 건`,
      body: `안녕하세요, ${tx.partner} 담당자님.\n${b.name}입니다.\n\n아래 거래에 대해 (전자)세금계산서 발급을 부탁드립니다.\n\n- 거래일: ${dot(tx.date)}\n- 내용: ${tx.item}\n- 금액: 합계 ${won(tx.supply + tx.vat)} (공급가액 ${won(tx.supply)}, 세액 ${won(tx.vat)})\n\n공급받는 자 정보\n- 상호: ${b.name}\n- 사업자등록번호: ${b.bizNo}\n${situation ? `\n${situation}\n` : ""}\n확인 후 회신 부탁드립니다. 감사합니다.\n\n${b.name} 드림`,
    };
  }
  const s = summarize(periodTx);
  if (kind === "세무사 자료 전달") {
    return {
      subject: `[${b.name}] ${periodLabel(data.period)} 부가세 신고 자료 전달`,
      body: `안녕하세요, [세무사님 성함] 세무사님.\n${b.name}입니다.\n\n${periodLabel(data.period)} 부가가치세 신고 자료를 정리해 보내 드립니다.\n\n- 거래 ${s.counts.total}건 중 확정 ${s.counts.total - s.counts.pending}건, 검토 필요 ${s.counts.pending}건\n- 확정 거래 기준 매출세액 ${won(s.salesVat)}, 공제 매입세액 ${won(s.buyVat)} (참고용)\n${situation ? `\n${situation}\n` : ""}${attach ? "\n첨부한 엑셀 파일에 거래별 분류와 사유를 정리해 두었습니다.\n" : ""}\n검토 필요 거래와 불공제 후보 판단에 확인 부탁드립니다.\n감사합니다.\n\n${b.name} 드림`,
    };
  }
  return { subject: `[${b.name}] 문의드립니다`, body: `안녕하세요.\n${b.name}입니다.\n\n${situation || "[내용]"}\n\n감사합니다.\n\n${b.name} 드림` };
}
