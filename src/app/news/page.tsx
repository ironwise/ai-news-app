import { UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { normalizeSearchKeyword } from "@/lib/news-filter";
import { signInPathFor } from "@/lib/redirect-url";
import { CategoryTabs } from "./_components/CategoryTabs";
import { CollectNewsButton } from "./_components/CollectNewsButton";
import { NewsCard } from "./_components/NewsCard";
import { NewsSearch } from "./_components/NewsSearch";
import {
  countArticlesByCategory,
  getOrSeedCategories,
  listArticles,
} from "@/db/queries";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

type NewsPageProps = {
  searchParams: Promise<{
    category?: string | string[];
    /** 키워드 검색어 */
    q?: string | string[];
  }>;
};

export default async function NewsPage({ searchParams }: NewsPageProps) {
  // 데이터에 접근하는 이 지점에서 직접 보호한다 (경로 매칭에 의존하지 않음).
  // 로그인 UI는 모달 하나로 모았으므로 루트로 보낸다 — 거기서 모달을 띄우고
  // 로그인에 성공하면 이 경로로 되돌린다.
  const { userId } = await auth();
  if (!userId) {
    redirect(signInPathFor("/news"));
  }

  const { category, q } = await searchParams;
  const requestedFilter = Array.isArray(category) ? category[0] : category;
  const keyword = normalizeSearchKeyword(q);

  const [categories, counts] = await Promise.all([
    getOrSeedCategories(userId),
    // 탭의 건수도 검색 범위 안에서 센다 — 탭 숫자와 보이는 목록이 어긋나지 않게.
    countArticlesByCategory(userId, keyword),
  ]);

  // 존재하지 않는 카테고리 id가 쿼리로 들어오면 '전체'로 되돌린다.
  const activeFilter =
    requestedFilter === "uncategorized" ||
    (requestedFilter && categories.some((c) => c.id === requestedFilter))
      ? requestedFilter
      : undefined;

  const articles = await listArticles(userId, {
    category: activeFilter,
    keyword,
  });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI 뉴스</h1>
          <p className="mt-1 text-sm break-keep text-slate-500">
            TechCrunch · The Verge에 지난 24시간 동안 올라온 AI 뉴스를 모읍니다.
          </p>
        </div>
        <div className="flex items-start gap-4">
          <CollectNewsButton />
          <div className="flex flex-col items-end gap-2">
            <UserButton />
            <Link
              href="/categories"
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              카테고리 관리
            </Link>
          </div>
        </div>
      </header>

      {/* 검색은 카테고리보다 넓은 범위를 좁히므로 탭 위에 둔다 —
          탭의 건수는 이 검색 결과를 카테고리별로 나눈 값이다.
          key로 적용된 검색어가 바뀔 때 입력창을 다시 만든다 (뒤로 가기 포함). */}
      <div className="mb-4">
        <NewsSearch
          key={keyword ?? ""}
          basePath="/news"
          keyword={keyword}
          category={activeFilter}
          resultCount={counts.total}
        />
      </div>

      <div className="mb-6">
        <CategoryTabs
          categories={categories}
          counts={counts}
          active={activeFilter}
          keyword={keyword}
        />
      </div>

      {articles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          {/* '아예 없음' · '이 카테고리만 비어 있음' · '검색 결과 없음'은 다른 문구다.
              검색 중일 때 counts는 검색 범위 안의 값이므로 그 분기에서는 쓰지 않는다. */}
          <p className="text-sm break-keep text-slate-600">
            {keyword
              ? `'${keyword}'에 해당하는 뉴스가 없습니다.`
              : counts.total === 0
                ? "아직 수집된 뉴스가 없습니다. '뉴스 가져오기'를 눌러보세요."
                : "이 카테고리에 해당하는 뉴스가 없습니다."}
          </p>
          {keyword && (
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed break-keep text-slate-500">
              제목과 요약에서 키워드를 찾습니다. 다른 키워드로 검색해 보세요.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <NewsCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </main>
  );
}
