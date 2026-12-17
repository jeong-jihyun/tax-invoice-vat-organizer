export type Kind = "매출" | "매입";
export type DocType = "전자세금계산서" | "종이세금계산서" | "카드" | "현금영수증" | "기타";
/** 검토 상태: 사용자가 확인했는지 여부 */
export type Status = "검토 필요" | "확정";
/** 분류: 매입은 공제/불공제, 매출은 과세/영세율/면세 */
export type Category = "공제 후보" | "불공제 후보" | "과세 매출" | "영세율 매출" | "면세";

export interface Attachment {
  id: string; // IndexedDB 키
  name: string;
  type: string;
  size: number;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  kind: Kind;
  docType: DocType;
  partner: string;
  bizNo?: string;
  item: string;
  supply: number; // 공급가액
  vat: number; // 세액
  status: Status;
  category: Category;
  reason: string; // 검토 참고 사유(자동 제안 근거)
  memo: string;
  flags?: ("중복 의심" | "자료 대기")[];
  attachments?: Attachment[];
  source?: string; // 불러온 파일 이름 등
  rule?: string; // 적용된 자동 분류 규칙 이름
  createdAt: number;
  updatedAt: number;
}

export interface Business {
  name: string;
  bizNo: string;
  taxType: "일반과세자" | "간이과세자";
  industry: string;
}

export interface Period {
  year: number;
  half: 1 | 2; // 1기(1~6월) / 2기(7~12월)
}

export interface ChecklistState {
  [key: string]: boolean;
}

import type { PartnerMemo, Vehicle } from "./rules";

export interface AppData {
  version: 1;
  business: Business;
  period: Period;
  transactions: Transaction[];
  checklist: ChecklistState;
  isDemo: boolean;
  vehicle?: Vehicle;
  partnerMemory?: Record<string, PartnerMemo>;
  mailHistory?: MailRecord[];
}

/** AI 메일 작성 이력 (최근 50개, 기기 저장) */
export interface MailRecord {
  id: string;
  at: number;
  kind: "세무사 자료 전달" | "거래처 증빙 요청" | "자유 작성";
  to: string;
  situation: string;
  txId?: string;
  attach: boolean;
  subject: string;
  body: string;
  byAi: boolean;
}
