/**
 * Gemini 중계: 휴대폰 브라우저에서 Google로 바로 보내면 막히는 경우(Failed to fetch)가 있어 서버를 거친다.
 * 키는 사용자가 매 요청 헤더로 보내며 서버에 저장·기록하지 않는다. 허용된 주소(모델 목록·generateContent)만 중계.
 */
export const runtime = "nodejs";
export const maxDuration = 300;

const API = "https://generativelanguage.googleapis.com/v1beta/";
const ALLOWED = /^(models(\?pageSize=\d+)?|models\/[\w.-]+:generateContent)$/;

export async function POST(req: Request) {
  const key = req.headers.get("x-goog-api-key") || "";
  const path = req.headers.get("x-gemini-path") || "";
  if (!key || !ALLOWED.test(path)) return Response.json({ error: { message: "잘못된 요청입니다." } }, { status: 400 });
  const isGen = path.includes(":generateContent");
  const body = isGen ? await req.text() : undefined;
  try {
    const r = await fetch(API + path, {
      method: isGen ? "POST" : "GET",
      headers: { "x-goog-api-key": key, ...(isGen ? { "Content-Type": "application/json" } : {}) },
      body,
    });
    return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { message: "서버에서 Google에 연결하지 못했어요." } }, { status: 502 });
  }
}
