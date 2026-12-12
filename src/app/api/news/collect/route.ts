import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { articles, type NewArticle } from "@/db/schema";
import {
  COLLECT_WINDOW_HOURS,
  collectWindowStart,
  fetchAllFeeds,
} from "@/lib/rss";

// RSS를 읽어 그대로 저장하는 단계다. Claude 호출이 없어 수 초 안에 끝난다.
export const maxDuration = 30;

export type CollectNewsResult = {
  /** 수집 기간 안에서 피드가 준 기사 수 */
  fetched: number;
  /** 수집 기간을 벗어나(또는 발행일이 없어) 제외한 기사 수 */
  outOfWindow: number;
  created: number;
  /** 이미 수집해 둬서 건너뛴 기사 수 */
  skipped: number;
  /** 수집 기간(시간). 클라이언트 문구에 쓴다 */
  windowHours: number;
  errors: string[];
};

export async function POST() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      { error: "로그인이 필요합니다." },
      { status: 401 },
    );
  }

  const errors: string[] = [];

  // 1. 지난 24시간의 피드 수집 — 한쪽 피드가 실패해도 나머지는 그대로 진행한다.
  const {
    items,
    outOfWindow,
    errors: feedErrors,
  } = await fetchAllFeeds(collectWindowStart());
  errors.push(...feedErrors);

  const common = {
    outOfWindow,
    windowHours: COLLECT_WINDOW_HOURS,
    errors,
  };

  if (items.length === 0) {
    return NextResponse.json<CollectNewsResult>(
      { fetched: 0, created: 0, skipped: 0, ...common },
      // 기간 안에 기사가 없는 것은 정상이지만, 피드를 못 읽은 것은 실패다.
      { status: errors.length > 0 ? 502 : 200 },
    );
  }

  // 2. 이미 수집한 기사 제외 — (userId, guid) 유니크 제약과 짝을 이룬다.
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
    return NextResponse.json<CollectNewsResult>({
      fetched: items.length,
      created: 0,
      skipped,
      ...common,
    });
  }

  // 3. 저장 — 번역·요약·분류는 비워 둔다. 나중 Claude 단계가 title_ko가 비어 있는
  //    행을 찾아 채우고, 그때까지 카드는 원문 제목·발췌로 표시된다.
  const rows: NewArticle[] = freshItems.map((item) => ({
    userId,
    source: item.source,
    guid: item.guid,
    url: item.url,
    originalTitle: item.title,
    originalExcerpt: item.excerpt || null,
    author: item.author,
    publishedAt: item.publishedAt,
  }));

  // 동시 요청이 겹쳐도 유니크 제약에 걸린 건만 조용히 건너뛴다.
  const inserted = await db
    .insert(articles)
    .values(rows)
    .onConflictDoNothing({ target: [articles.userId, articles.guid] })
    .returning({ id: articles.id });

  return NextResponse.json<CollectNewsResult>({
    fetched: items.length,
    created: inserted.length,
    skipped,
    ...common,
  });
}
