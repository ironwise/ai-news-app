import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray } from "drizzle-orm";
import pLimit from "p-limit";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { getOrSeedCategories } from "@/db/queries";
import { articles, type NewArticle } from "@/db/schema";
import {
  analyzeArticle,
  describeClaudeError,
  isRetryableClaudeError,
  resolveCategoryId,
} from "@/lib/claude";
import { fetchAllFeeds, type FeedItem } from "@/lib/rss";

// NOTE: 수집은 `POST /api/news/collect`(RSS 전용)로 옮겼고 UI는 그쪽만 호출한다.
// 이 라우트는 번역·요약·분류 단계를 `POST /api/news/analyze`로 재편할 때까지
// 참고용으로 남겨 둔 것이다 — 저장된 기사(title_ko가 빈 행)를 UPDATE하는 형태가 된다.

// Claude 호출이 기사당 수 초 걸리므로 넉넉하게 잡는다.
export const maxDuration = 60;

/** Claude 동시 호출 수 — 레이트 리밋과 전체 소요시간의 절충 */
const CONCURRENCY = 4;

export type FetchNewsResult = {
  fetched: number;
  created: number;
  skipped: number;
  failed: number;
  errors: string[];
};

/** 429/5xx는 한 번만 짧게 재시도한다. */
async function analyzeWithRetry(
  item: FeedItem,
  categories: Awaited<ReturnType<typeof getOrSeedCategories>>,
) {
  try {
    return await analyzeArticle(item, categories);
  } catch (error) {
    if (!isRetryableClaudeError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    return analyzeArticle(item, categories);
  }
}

export async function POST() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const errors: string[] = [];

  // 1. 피드 수집 (한쪽이 실패해도 나머지는 진행)
  const { items, errors: feedErrors } = await fetchAllFeeds();
  errors.push(...feedErrors);

  if (items.length === 0) {
    return NextResponse.json<FetchNewsResult>(
      { fetched: 0, created: 0, skipped: 0, failed: 0, errors },
      { status: errors.length > 0 ? 502 : 200 },
    );
  }

  // 2. 이미 수집한 기사 제외 — (userId, guid) 유니크 제약과 짝을 이룬다
  const existing = await db
    .select({ guid: articles.guid })
    .from(articles)
    .where(
      and(
        eq(articles.userId, userId),
        inArray(
          articles.guid,
          items.map((i) => i.guid),
        ),
      ),
    );

  const existingGuids = new Set(existing.map((row) => row.guid));
  const freshItems = items.filter((item) => !existingGuids.has(item.guid));
  const skipped = items.length - freshItems.length;

  if (freshItems.length === 0) {
    return NextResponse.json<FetchNewsResult>({
      fetched: items.length,
      created: 0,
      skipped,
      failed: 0,
      errors,
    });
  }

  // 3. 카테고리 로드 (신규 사용자면 기본 카테고리를 먼저 심는다)
  const categories = await getOrSeedCategories(userId);

  // 4. Claude로 번역·요약·분류. 한 건이 실패해도 전체를 중단하지 않는다.
  const limit = pLimit(CONCURRENCY);
  const settled = await Promise.all(
    freshItems.map((item) =>
      limit(async (): Promise<NewArticle | null> => {
        try {
          const analysis = await analyzeWithRetry(item, categories);
          return {
            userId,
            source: item.source,
            guid: item.guid,
            url: item.url,
            originalTitle: item.title,
            originalExcerpt: item.excerpt || null,
            author: item.author,
            titleKo: analysis.titleKo,
            summaryKo: analysis.summaryKo,
            keyPoints: analysis.keyPoints,
            categoryId: resolveCategoryId(analysis.categoryName, categories),
            publishedAt: item.publishedAt,
          };
        } catch (error) {
          errors.push(`"${item.title}": ${describeClaudeError(error)}`);
          return null;
        }
      }),
    ),
  );

  const rows = settled.filter((row): row is NewArticle => row !== null);
  const failed = settled.length - rows.length;

  // 5. 저장 — 동시 요청이 겹쳐도 유니크 제약에 걸린 건만 조용히 건너뛴다
  let created = 0;
  if (rows.length > 0) {
    const inserted = await db
      .insert(articles)
      .values(rows)
      .onConflictDoNothing({
        target: [articles.userId, articles.guid],
      })
      .returning({ id: articles.id });
    created = inserted.length;
  }

  return NextResponse.json<FetchNewsResult>({
    fetched: items.length,
    created,
    skipped,
    failed,
    errors,
  });
}
