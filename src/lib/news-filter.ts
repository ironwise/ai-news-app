/**
 * 기사 목록 화면의 필터 상태는 주소로만 표현된다 — 카테고리는 `?category=`,
 * 검색어는 `?q=`, 페이지는 `?page=`다. 그 값을 읽고(정규화) 쓰는(주소 조립) 일을
 * 한곳에 모아 두어 탭·검색창·페이지네이션이 서로 다른 규칙을 갖지 않게 한다.
 * 클라이언트 컴포넌트도 import하므로 DB에 의존하지 않는 순수 모듈로 유지한다.
 */

/** 검색 입력의 최대 길이 — input의 maxLength와 서버 정규화가 같은 값을 쓴다. */
export const SEARCH_KEYWORD_MAX_LENGTH = 50;

/** 검색어를 담는 쿼리 파라미터 이름 */
export const SEARCH_PARAM = "q";

/**
 * 검색어를 정규화한다. 공백만 입력한 경우와 `?q=`만 남은 주소를 모두 undefined로
 * 떨어뜨려 '검색하지 않음'과 같게 만든다 — 같은 화면에 주소가 두 개 생기지 않도록.
 * 쿼리는 같은 키가 두 번 올 수 있으므로 배열도 받는다.
 */
export function normalizeSearchKeyword(
  value?: string | string[],
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;

  const trimmed = raw
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, SEARCH_KEYWORD_MAX_LENGTH);

  return trimmed.length > 0 ? trimmed : undefined;
}

/** 주소에 함께 담기는 목록 필터. 화면마다 쓰는 항목이 다르다. */
export type NewsFilterParams = {
  /** "uncategorized" 또는 카테고리 id — 없으면 '전체' (`/news`) */
  category?: string;
  /** 정규화된 검색어 — 없으면 검색하지 않음 */
  keyword?: string;
  /** 1부터 시작하는 페이지 번호 (`/dashboard`) */
  page?: number;
};

/**
 * 목록 화면의 주소를 만든다. 카테고리를 바꿔도 검색어가 유지되고, 페이지를 넘겨도
 * 검색어가 유지되어야 하므로 링크는 이 함수로만 만든다.
 *
 * 비어 있는 값과 **1페이지는 쿼리에서 뺀다** — 같은 화면에 주소가 두 개 생기지 않게.
 * `page`를 주지 않으면 1페이지로 돌아가므로, 필터를 바꾸는 링크는 그냥 생략하면 된다.
 */
export function newsHref(
  basePath: string,
  { category, keyword, page }: NewsFilterParams = {},
): string {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (keyword) params.set(SEARCH_PARAM, keyword);
  if (page !== undefined && page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
