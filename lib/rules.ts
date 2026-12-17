/**
 * 규칙 기반 분류 후보 (세무 판단이 아니라 '확인할 거리'를 제시하는 용도)
 * 근거: 부가가치세법 제39조(공제하지 아니하는 매입세액), 같은 법 제46조·시행령 제88조(신용카드매출전표 등 공제 제외 업종)
 */
import type { Category, Transaction } from "./types";

export type Vehicle = "미선택" | "없음" | "일반 승용차" | "경차·9인승 이상·화물차";
export interface PartnerMemo { partner: string; category: Category; at: number }
export interface RuleCtx { vehicle: Vehicle; memory: Record<string, PartnerMemo> }
export interface RuleResult { category: Category; reason: string; rule: string; noProof?: boolean }

export const normPartner = (s: string) => s.replace(/\s|\(.*?\)|㈜|주식회사|\(주\)/g, "").toLowerCase();
const has = (text: string, words: string[]) => words.some((w) => text.includes(w.toLowerCase()));

const CARD_EXCLUDED: { label: string; words: string[] }[] = [
  { label: "목욕·이발·미용업", words: ["목욕", "사우나", "찜질", "이발", "미용", "헤어", "네일", "피부관리", "왁싱"] },
  { label: "여객운송업(택시·항공·KTX·버스 등)", words: ["택시", "카카오t", "항공", "에어", "korail", "코레일", "ktx", "srt", "고속버스", "시외버스", "티머니"] },
  { label: "입장권 발행 사업(영화·공연·놀이공원 등)", words: ["cgv", "메가박스", "롯데시네마", "영화", "공연", "티켓", "입장권", "에버랜드", "롯데월드", "놀이공원", "워터파크"] },
  { label: "미용 목적 성형 등 의료용역", words: ["성형"] },
  { label: "동물 진료용역", words: ["동물병원", "동물의료", "애견병원"] },
  { label: "무도학원·자동차운전학원", words: ["운전학원", "무도학원"] },
];
const ENTERTAIN = ["접대", "거래처", "선물", "경조사", "화환", "축의", "조의", "부의", "답례", "기업업무추진", "골프"];
const CAR = ["주유", "주유소", "sk에너지", "gs칼텍스", "s-oil", "에쓰오일", "현대오일", "알뜰주유", "충전소", "lpg", "세차", "정비", "카센터", "타이어", "자동차", "차량", "주차", "통행료", "하이패스", "렌터카", "렌트카", "리스"];
const EXEMPT = ["수도", "상수도", "도서", "서점", "교보문고", "yes24", "알라딘", "보험", "병원", "의원", "약국", "은행"];
const PERSONAL = ["생활용품", "마트", "이마트", "홈플러스", "코스트코", "편의점", "백화점", "의류", "쿠팡", "배달의민족", "요기요"];
const MEAL = ["식당", "음식", "식사", "한식", "중식", "일식", "카페", "커피", "치킨", "피자", "회식"];

export function classify(t: Pick<Transaction, "kind" | "docType" | "partner" | "item" | "memo" | "vat" | "bizNo">, ctx: RuleCtx): RuleResult {
  const text = `${t.partner} ${t.item} ${t.memo ?? ""}`.toLowerCase();
  const isCardish = t.docType === "카드" || t.docType === "현금영수증";
  const isInvoice = t.docType === "전자세금계산서" || t.docType === "종이세금계산서";

  if (t.kind === "매출") {
    if (t.vat === 0) return { category: "영세율 매출", rule: "매출 세액 0원", reason: "세액이 0원인 매출이에요. 수출 등 영세율인지, 면세 매출인지 확인해 주세요." };
    return { category: "과세 매출", rule: "과세 매출", reason: "세액이 있는 과세 매출이에요. 금액이 증빙과 같은지 확인해 주세요." };
  }

  const memo = ctx.memory[normPartner(t.partner)];
  if (memo) return { category: memo.category, rule: "거래처 기억", reason: `전에 이 거래처를 '${memo.category}'(으)로 확정했어요. 이번 거래도 같은 성격인지 확인해 주세요.` };

  if (t.vat === 0) return { category: "불공제 후보", rule: "세액 0원", reason: "세액이 0원이라 공제할 금액이 없어요. 면세 품목이거나 세액이 구분되지 않은 영수증일 수 있어요." };

  if (isCardish) {
    const ex = CARD_EXCLUDED.find((g) => has(text, g.words));
    if (ex) return { category: "불공제 후보", rule: "카드 공제 제외 업종", reason: `${ex.label}은(는) 카드·현금영수증으로 결제하면 매입세액을 공제받을 수 없는 업종이에요. 업종이 맞는지 확인해 주세요.` };
  }

  if (has(text, ENTERTAIN)) return { category: "불공제 후보", rule: "기업업무추진비(접대비)", reason: "거래처 접대·선물·경조사 성격의 지출은 매입세액을 공제받을 수 없어요. 직원 복리후생이나 광고 목적이면 공제 후보로 바꿔 주세요." };

  if (has(text, CAR)) {
    if (ctx.vehicle === "경차·9인승 이상·화물차") return { category: "공제 후보", rule: "업무 차량(공제 가능 차종)", reason: "설정한 업무 차량이 경차·9인승 이상·화물차라 차량 관련 지출은 공제 후보예요. 업무에 쓴 차량 지출인지 확인해 주세요." };
    if (ctx.vehicle === "일반 승용차") return { category: "불공제 후보", rule: "비영업용 소형승용차", reason: "일반 승용차(8인승 이하, 경차 제외)의 구입·임차·유지비(주유·수리·주차 등)는 매입세액을 공제받을 수 없어요." };
    if (ctx.vehicle === "없음") return { category: "불공제 후보", rule: "차량 지출(업무 차량 없음)", reason: "설정에서 업무 차량이 없다고 했어요. 사업과 관련된 차량 지출인지 확인해 주세요." };
    return { category: "공제 후보", rule: "차량 지출(차종 확인 필요)", reason: "차량 관련 지출로 보여요. 설정에서 업무 차량 종류를 고르면 공제 여부를 자동으로 판단해요." };
  }

  if (has(text, EXEMPT)) return { category: "불공제 후보", rule: "면세 품목 의심", reason: "수도·도서·보험·의료 등은 면세라 공제할 세액이 없는 경우가 많아요. 세액이 실제로 있는지 확인해 주세요." };

  if (t.docType === "기타") return { category: "공제 후보", rule: "적격 증빙 없음", noProof: true, reason: "세금계산서나 사업자 카드·현금영수증 같은 적격 증빙이 있어야 공제받을 수 있어요. 증빙을 받아 붙여 주세요." };

  if (isInvoice && !t.bizNo) return { category: "공제 후보", rule: "세금계산서 기재 확인", reason: "세금계산서에 공급자 사업자등록번호가 없어요. 필요적 기재사항이 빠지면 공제받을 수 없으니 확인해 주세요." };

  if (has(text, PERSONAL)) return { category: "공제 후보", rule: "개인 지출 의심", reason: "개인 지출이 섞이기 쉬운 곳이에요. 사업에 쓴 물품인지 확인해 주세요." };

  if (has(text, MEAL)) return { category: "공제 후보", rule: "식대 목적 확인", reason: "직원 식대·회식(복리후생)이면 공제 후보, 거래처 접대면 불공제예요. 누구와 먹었는지 메모해 주세요." };

  return { category: "공제 후보", rule: "기본", reason: "자동 규칙에 걸리는 항목이 없어요. 사업에 쓴 지출이고 적격 증빙이 있으면 공제 후보예요." };
}

/** 검토 필요 거래에 규칙 적용 (확정 거래·중복 의심 사유는 건드리지 않음) */
export function applyRules(t: Transaction, ctx: RuleCtx): Transaction {
  if (t.status === "확정") return t;
  const r = classify(t, ctx);
  const dup = t.flags?.includes("중복 의심");
  let flags: NonNullable<Transaction["flags"]> = (t.flags ?? []).filter((f) => f !== "자료 대기");
  if (r.noProof && !t.attachments?.length) flags = [...flags, "자료 대기"];
  return { ...t, category: r.category, rule: r.rule, reason: dup ? t.reason : r.reason, flags };
}
