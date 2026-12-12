import { and, desc, eq, ilike, isNull, lt, or, sql } from "drizzle-orm";

import { db } from "./index";
import { articles, categories, type Category } from "./schema";

/** 신규 사용자에게 처음 심어주는 기본 카테고리. description은 Claude 분류 힌트로 쓰인다. */
const DEFAULT_CATEGORIES: ReadonlyArray<
  Pick<Category, "name" | "description" | "color"> & { sortOrder: number }
> = [
  {
    name: "모델/연구",
    description:
      "새로운 AI 모델 공개, 연구 논문, 벤치마크 결과, 기술적 성능 개선에 관한 소식",
    color: "violet",
    sortOrder: 0,
  },
  {
    name: "제품·서비스",
    description:
      "소비자용·기업용 AI 제품이나 기능의 출시·업데이트, 앱, API, 개발자 도구",
    color: "blue",
    sortOrder: 1,
  },
  {
    name: "기업·투자",
    description:
      "투자 유치, 인수합병, 실적 발표, 기업 가치, 경영진 인사, 조직 개편",
    color: "emerald",
    sortOrder: 2,
  },
  {
    name: "정책·규제",
    description:
      "정부 규제와 법률, 소송, 저작권 분쟁, 표준 제정, 국가 간 수출 통제",
    color: "amber",
    sortOrder: 3,
  },
  {
    name: "인프라·반도체",
    description:
      "AI 반도체와 GPU, 데이터센터, 클라우드 인프라, 전력 수급, 공급망",
    color: "cyan",
    sortOrder: 4,
  },
  {
    name: "사회·윤리",
    description:
      "AI의 사회적 영향, 일자리와 노동, 안전성, 편향과 차별, 오용과 사기",
    color: "rose",
    sortOrder: 5,
  },
];

/**
 * 사용자의 카테고리 목록을 반환한다.
 * 카테고리가 하나도 없는 신규 사용자에게는 기본 카테고리를 먼저 심는다.
 */
export async function getOrSeedCategories(userId: string): Promise<Category[]> {
  const existing = await listCategories(userId);
  if (existing.length > 0) {
    return existing;
  }

  await db
    .insert(categories)
    .values(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })))
    .onConflictDoNothing();

  return listCategories(userId);
}

export async function listCategories(userId: string): Promise<Category[]> {
  return db
    .select()
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(categories.sortOrder, categories.name);
}

export type ArticleListItem = {
  id: string;
  source: string;
  url: string;
  originalTitle: string;
  // 요약이 아직 없을 때 카드가 대신 보여 줄 RSS 발췌
  originalExcerpt: string | null;
  // 번역·요약 전(수집 직후)에는 비어 있다 — 카드가 원문으로 떨어뜨린다.
  titleKo: string | null;
  summaryKo: string | null;
  keyPoints: string[];
  // 가공이 실패해 번역이 비어 있는 이유 (성공·대기 중이면 null)
  analysisError: string | null;
  publishedAt: Date | null;
  notionPageId: string | null;
  notionPageUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
};

/** `categoryFilter`: undefined = 전체, "uncategorized" = 미분류, 그 외 = 카테고리 id */
function categoryCondition(categoryFilter?: string) {
  if (categoryFilter === undefined) return undefined;
  return categoryFilter === "uncategorized"
    ? isNull(articles.categoryId)
    : eq(articles.categoryId, categoryFilter);
}

/**
 * LIKE 와일드카드를 사용자 입력 그대로 쓰면 '%'나 '_'가 임의 일치가 된다 —
 * Postgres의 기본 이스케이프 문자(`\`)로 막는다.
 */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * 키워드 검색 조건. 한국어 제목·요약과 **원문 제목·발췌를 함께** 본다 —
 * 번역이 아직 없거나 실패한 기사도 원문으로는 찾혀야 하기 때문이다
 * (카드가 원문으로 떨어지는 것과 같은 이유).
 * 핵심 포인트는 요약에서 뽑은 문장이라 따로 넣지 않는다.
 * 검색어가 없으면 조건을 걸지 않는다(= 전체).
 */
function searchCondition(keyword?: string) {
  if (!keyword) return undefined;

  const pattern = `%${escapeLikePattern(keyword)}%`;
  return or(
    ilike(articles.titleKo, pattern),
    ilike(articles.summaryKo, pattern),
    ilike(articles.originalTitle, pattern),
    ilike(articles.originalExcerpt, pattern),
  );
}

/**
 * 목록·건수 함수가 공유하는 필터. 주지 않은 항목은 조건을 걸지 않는다(= 전체).
 * 필터 의미가 어긋나지 않도록 조건은 `articleFilterCondition()` 한 곳에서만 만든다.
 */
export type ArticleFilter = {
  /** undefined = 전체, "uncategorized" = 미분류, 그 외 = 카테고리 id */
  category?: string;
  /** 정규화된 검색어 (`normalizeSearchKeyword`) — undefined면 검색하지 않음 */
  keyword?: string;
};

function articleFilterCondition(filter: ArticleFilter = {}) {
  return and(
    categoryCondition(filter.category),
    searchCondition(filter.keyword),
  );
}

/** 페이지네이션 구간. 주면 그만큼만 가져온다 (주지 않으면 전체). */
export type ArticleSlice = { limit: number; offset: number };

export async function listArticles(
  userId: string,
  filter?: ArticleFilter,
  slice?: ArticleSlice,
): Promise<ArticleListItem[]> {
  const query = db
    .select({
      id: articles.id,
      source: articles.source,
      url: articles.url,
      originalTitle: articles.originalTitle,
      originalExcerpt: articles.originalExcerpt,
      titleKo: articles.titleKo,
      summaryKo: articles.summaryKo,
      keyPoints: articles.keyPoints,
      analysisError: articles.analysisError,
      publishedAt: articles.publishedAt,
      notionPageId: articles.notionPageId,
      notionPageUrl: articles.notionPageUrl,
      categoryId: articles.categoryId,
      categoryName: categories.name,
      categoryColor: categories.color,
    })
    .from(articles)
    .leftJoin(categories, eq(articles.categoryId, categories.id))
    .where(and(eq(articles.userId, userId), articleFilterCondition(filter)))
    .orderBy(
      sql`${articles.publishedAt} desc nulls last`,
      desc(articles.fetchedAt),
    )
    .$dynamic();

  return slice ? query.limit(slice.limit).offset(slice.offset) : query;
}

/**
 * 페이지네이션용 전체 건수. `filter`의 의미는 `listArticles`와 같다.
 * 마지막 페이지 번호를 알아야 하므로 목록과 별개로 센다.
 */
export async function countArticles(
  userId: string,
  filter?: ArticleFilter,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(articles)
    .where(and(eq(articles.userId, userId), articleFilterCondition(filter)));

  return row?.count ?? 0;
}

/**
 * 카테고리 탭에 표시할 기사 수 — 카테고리별 + 미분류.
 * `keyword`를 주면 검색 결과 안에서 센다 — 탭의 건수와 화면에 보이는 목록이
 * 어긋나지 않게 하기 위함이다 (카테고리 조건은 탭마다 다르므로 받지 않는다).
 */
export async function countArticlesByCategory(
  userId: string,
  keyword?: string,
) {
  const rows = await db
    .select({
      categoryId: articles.categoryId,
      count: sql<number>`count(*)::int`,
    })
    .from(articles)
    .where(and(eq(articles.userId, userId), searchCondition(keyword)))
    .groupBy(articles.categoryId);

  const byCategory = new Map<string, number>();
  let uncategorized = 0;
  let total = 0;

  for (const row of rows) {
    total += row.count;
    if (row.categoryId === null) {
      uncategorized = row.count;
    } else {
      byCategory.set(row.categoryId, row.count);
    }
  }

  return { byCategory, uncategorized, total };
}

/**
 * 가공(번역·요약·분류)을 몇 번까지 시도할지. 발췌가 깨진 기사를 버튼을 누를 때마다
 * 영원히 재호출하지 않기 위한 상한이다 — Claude 호출은 유료다.
 */
export const MAX_ANALYSIS_ATTEMPTS = 2;

/** 2단계의 작업 큐 조건: 아직 번역이 없고 재시도 상한에 걸리지 않은 기사 */
function pendingCondition(userId: string) {
  return and(
    eq(articles.userId, userId),
    isNull(articles.titleKo),
    lt(articles.analysisAttempts, MAX_ANALYSIS_ATTEMPTS),
  );
}

/** 가공 단계가 Claude에 넘길 최소 정보 */
export type PendingArticle = {
  id: string;
  source: string;
  title: string;
  excerpt: string | null;
};

/**
 * 번역·요약·분류를 기다리는 기사를 최신순으로 가져온다.
 * 한 번에 다 처리하지 않고 배치로 끊어 가져오므로 `limit`이 필수다.
 */
export async function listPendingArticles(
  userId: string,
  limit: number,
): Promise<PendingArticle[]> {
  return db
    .select({
      id: articles.id,
      source: articles.source,
      title: articles.originalTitle,
      excerpt: articles.originalExcerpt,
    })
    .from(articles)
    .where(pendingCondition(userId))
    .orderBy(
      sql`${articles.publishedAt} desc nulls last`,
      desc(articles.fetchedAt),
    )
    .limit(limit);
}

/** 큐에 남은 건수 — 버튼이 진행률과 남은 배치 여부를 판단하는 데 쓴다. */
export async function countPendingArticles(userId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(articles)
    .where(pendingCondition(userId));

  return row?.count ?? 0;
}

export type ArticleAnalysisUpdate = {
  titleKo: string;
  summaryKo: string;
  keyPoints: string[];
  categoryId: string | null;
};

/**
 * 가공 결과를 기사 행에 쓴다. 건별로 커밋해 한 건의 실패가 나머지를 되돌리지 않게 한다.
 * `userId` 조건으로 남의 기사를 쓰지 못하게 막는다.
 */
export async function saveAnalysis(
  userId: string,
  articleId: string,
  analysis: ArticleAnalysisUpdate,
): Promise<void> {
  await db
    .update(articles)
    .set({ ...analysis, analysisError: null })
    .where(and(eq(articles.id, articleId), eq(articles.userId, userId)));
}

/**
 * 가공 실패를 기록한다. 시도 횟수를 올려 상한에 닿으면 큐에서 빠지고,
 * 이유는 카드에 그대로 보여 준다.
 */
export async function markAnalysisFailed(
  userId: string,
  articleId: string,
  message: string,
): Promise<void> {
  await db
    .update(articles)
    .set({
      analysisAttempts: sql`${articles.analysisAttempts} + 1`,
      analysisError: message,
    })
    .where(and(eq(articles.id, articleId), eq(articles.userId, userId)));
}

/**
 * 기사 한 건을 지운다. `userId` 조건으로 남의 기사를 지우지 못하게 막는다.
 * 대상이 없으면(이미 지워졌거나 남의 것) false다 — 호출 측이 문구를 정한다.
 */
export async function deleteArticle(
  userId: string,
  articleId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(articles)
    .where(and(eq(articles.id, articleId), eq(articles.userId, userId)))
    .returning({ id: articles.id });

  return deleted.length > 0;
}
