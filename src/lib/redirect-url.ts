/** 로그인 후 돌아갈 기본 경로 */
export const DEFAULT_AFTER_SIGN_IN = "/news";

/**
 * 쿼리로 들어온 `redirect_url`을 같은 출처의 경로로만 허용한다.
 *
 * 값을 그대로 리다이렉트에 쓰면 `//evil.com` 같은 입력으로 외부 사이트에 보낼 수 있다
 * (open redirect). 그래서 단일 슬래시로 시작하는 내부 경로만 통과시키고,
 * 통과한 값도 URL로 파싱해 pathname과 query만 다시 조립한다.
 */
export function sanitizeRedirectPath(
  value: string | string[] | undefined,
): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;

  // `//host` 는 프로토콜 상대 URL(외부), `\` 는 브라우저가 `/`로 바꿀 수 있다.
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return null;
  }

  try {
    // base는 자리를 채우기 위한 값일 뿐이다. raw가 단일 슬래시로 시작하므로
    // 결과는 항상 같은 출처의 경로가 된다.
    const url = new URL(raw, "http://internal.invalid");
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

/** 보호된 페이지에서 미로그인 사용자를 로그인 모달이 있는 루트로 보낼 때 쓴다. */
export function signInPathFor(returnTo: string): string {
  return `/?redirect_url=${encodeURIComponent(returnTo)}`;
}
