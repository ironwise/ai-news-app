import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { articles, categories } from "@/db/schema";
import { describeNotionError, saveArticleToNotion } from "@/lib/notion";

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      { error: "로그인이 필요합니다." },
      { status: 401 },
    );
  }

  let articleId: string;
  try {
    const body = await request.json();
    articleId = String(body?.articleId ?? "");
  } catch {
    return NextResponse.json(
      { error: "요청 본문을 읽을 수 없습니다." },
      { status: 400 },
    );
  }

  if (!articleId) {
    return NextResponse.json(
      { error: "articleId가 필요합니다." },
      { status: 400 },
    );
  }

  // 소유권 확인 — 다른 사용자의 기사는 저장할 수 없다.
  const [row] = await db
    .select({
      article: articles,
      categoryName: categories.name,
    })
    .from(articles)
    .leftJoin(categories, eq(articles.categoryId, categories.id))
    .where(and(eq(articles.id, articleId), eq(articles.userId, userId)))
    .limit(1);

  if (!row) {
    return NextResponse.json(
      { error: "기사를 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  // 이미 저장했다면 중복 생성하지 않고 그대로 돌려준다 (멱등).
  if (row.article.notionPageId) {
    return NextResponse.json({
      pageId: row.article.notionPageId,
      url: row.article.notionPageUrl,
      alreadySaved: true,
    });
  }

  try {
    const result = await saveArticleToNotion(row.article, row.categoryName);

    await db
      .update(articles)
      .set({
        notionPageId: result.pageId,
        notionPageUrl: result.url,
        notionSavedAt: new Date(),
      })
      .where(and(eq(articles.id, articleId), eq(articles.userId, userId)));

    return NextResponse.json({ ...result, alreadySaved: false });
  } catch (error) {
    console.error("[notion/save]", error);
    return NextResponse.json(
      { error: describeNotionError(error) },
      { status: 502 },
    );
  }
}
