import { and, desc, eq, isNull, sql } from "drizzle-orm";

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

/** 페이지네이션 구간. 주면 그만큼만 가져온다 (주지 않으면 전체). */
export type ArticleSlice = { limit: number; offset: number };

export async function listArticles(
  userId: string,
  categoryFilter?: string,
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
      publishedAt: articles.publishedAt,
      notionPageId: articles.notionPageId,
      notionPageUrl: articles.notionPageUrl,
      categoryId: articles.categoryId,
      categoryName: categories.name,
      categoryColor: categories.color,
    })
    .from(articles)
    .leftJoin(categories, eq(articles.categoryId, categories.id))
    .where(and(eq(articles.userId, userId), categoryCondition(categoryFilter)))
    .orderBy(
      sql`${articles.publishedAt} desc nulls last`,
      desc(articles.fetchedAt),
    )
    .$dynamic();

  return slice ? query.limit(slice.limit).offset(slice.offset) : query;
}

/**
 * 페이지네이션용 전체 건수. `categoryFilter`의 의미는 `listArticles`와 같다.
 * 마지막 페이지 번호를 알아야 하므로 목록과 별개로 센다.
 */
export async function countArticles(
  userId: string,
  categoryFilter?: string,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(articles)
    .where(and(eq(articles.userId, userId), categoryCondition(categoryFilter)));

  return row?.count ?? 0;
}

/** 카테고리 탭에 표시할 기사 수 — 카테고리별 + 미분류 */
export async function countArticlesByCategory(userId: string) {
  const rows = await db
    .select({
      categoryId: articles.categoryId,
      count: sql<number>`count(*)::int`,
    })
    .from(articles)
    .where(eq(articles.userId, userId))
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
