import { auth } from "@clerk/nextjs/server";
import pLimit from "p-limit";
import { NextResponse } from "next/server";

import {
  countPendingArticles,
  getOrSeedCategories,
  listPendingArticles,
  markAnalysisFailed,
  saveAnalysis,
  type PendingArticle,
} from "@/db/queries";
import type { Category } from "@/db/schema";
import {
  analyzeArticle,
  describeClaudeError,
  isRetryableClaudeError,
  resolveCategoryId,
} from "@/lib/claude";

// Claude 호출이 기사당 수 초 걸린다. 배치 하나가 이 안에 끝나도록 BATCH_SIZE를 잡는다.
export const maxDuration = 60;

/** 한 요청이 처리하는 기사 수. 전부 처리하려 들지 않고 클라이언트가 반복 호출한다. */
const BATCH_SIZE = 8;

/** Claude 동시 호출 수 — 레이트 리밋과 전체 소요시간의 절충 */
const CONCURRENCY = 4;

export type AnalyzeNewsResult = {
  /** 이 요청이 집어든 기사 수 */
  picked: number;
  /** 번역·요약·분류가 끝나 저장된 기사 수 */
  analyzed: number;
  /** 실패해 시도 횟수만 올라간 기사 수 */
  failed: number;
  /** 아직 큐에 남은 기사 수. 0보다 크면 클라이언트가 한 번 더 호출한다 */
  remaining: number;
  errors: string[];
};

/** 429/5xx는 한 번만 짧게 재시도한다. */
async function analyzeWithRetry(
  article: PendingArticle,
  categories: Category[],
) {
  try {
    return await analyzeArticle(article, categories);
  } catch (error) {
    if (!isRetryableClaudeError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    return analyzeArticle(article, categories);
  }
}

/**
 * 수집해 둔 기사를 Claude로 번역·요약·분류해 UPDATE 한다 (2단계).
 * 한 건의 실패가 나머지를 막지 않도록 건별로 저장하고, 남은 건수를 돌려줘
 * 클라이언트가 큐가 빌 때까지 다시 호출하게 한다.
 */
export async function POST() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      { error: "로그인이 필요합니다." },
      { status: 401 },
    );
  }

  // 1. 큐에서 한 배치만 집어 든다 (최신 기사 우선).
  const batch = await listPendingArticles(userId, BATCH_SIZE);

  if (batch.length === 0) {
    return NextResponse.json<AnalyzeNewsResult>({
      picked: 0,
      analyzed: 0,
      failed: 0,
      remaining: 0,
      errors: [],
    });
  }

  // 2. 분류 프롬프트에 들어갈 카테고리 (신규 사용자면 기본 카테고리를 먼저 심는다).
  const categories = await getOrSeedCategories(userId);

  // 3. 병렬 가공. 성공한 건은 즉시 저장하고 실패는 이유를 기록해 다음 배치로 넘긴다.
  const errors: string[] = [];
  const limit = pLimit(CONCURRENCY);

  const outcomes = await Promise.all(
    batch.map((article) =>
      limit(async (): Promise<boolean> => {
        try {
          const analysis = await analyzeWithRetry(article, categories);
          await saveAnalysis(userId, article.id, {
            titleKo: analysis.titleKo,
            summaryKo: analysis.summaryKo,
            keyPoints: analysis.keyPoints,
            categoryId: resolveCategoryId(analysis.categoryName, categories),
          });
          return true;
        } catch (error) {
          const message = describeClaudeError(error);
          errors.push(`"${article.title}": ${message}`);
          await markAnalysisFailed(userId, article.id, message);
          return false;
        }
      }),
    ),
  );

  const analyzed = outcomes.filter(Boolean).length;

  // 4. 남은 건수를 다시 센다 — 실패해 상한에 닿은 기사는 큐에서 빠진다.
  const remaining = await countPendingArticles(userId);

  return NextResponse.json<AnalyzeNewsResult>({
    picked: batch.length,
    analyzed,
    failed: batch.length - analyzed,
    remaining,
    errors,
  });
}
