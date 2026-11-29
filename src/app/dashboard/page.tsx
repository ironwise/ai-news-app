import { UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { countArticles, listArticles } from "@/db/queries";
import { signInPathFor } from "@/lib/redirect-url";
import { CollectNewsButton } from "@/app/news/_components/CollectNewsButton";
import { NewsCard } from "@/app/news/_components/NewsCard";
import { Pagination } from "./_components/Pagination";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

/** 한 페이지에 보여줄 카드 수 — lg(3열) 기준으로 꽉 찬 3줄 */
const PAGE_SIZE = 9;

type DashboardPageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  // 데이터에 접근하는 이 지점에서 직접 보호한다 (경로 매칭에 의존하지 않음).
  const { userId } = await auth();
  if (!userId) {
    redirect(signInPathFor("/dashboard"));
  }

  const { page: pageParam } = await searchParams;
  const requestedPage = Number(
    Array.isArray(pageParam) ? pageParam[0] : pageParam,
  );

  // 마지막 페이지를 알아야 범위를 벗어난 ?page=를 되돌릴 수 있다.
  const total = await countArticles(userId);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // 숫자가 아니거나 범위를 벗어난 값은 빈 화면 대신 가장 가까운 페이지로 떨어뜨린다
  // (존재하지 않는 카테고리를 '전체'로 되돌리는 /news와 같은 태도).
  const page = Number.isInteger(requestedPage)
    ? Math.min(Math.max(requestedPage, 1), totalPages)
    : 1;

  // 필터 없이 전체를 가져온다. 카테고리 이름·색은 listArticles의 leftJoin으로
  // 함께 오고, 정렬은 published_at desc(없으면 fetched_at desc)다.
  const articles = await listArticles(userId, undefined, {
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
          <p className="mt-1 text-sm text-slate-500">
            {total === 0
              ? "수집한 AI 뉴스를 최신순으로 모아 봅니다."
              : totalPages > 1
                ? `수집한 AI 뉴스 ${total}건 중 ${page}/${totalPages} 페이지입니다.`
                : `수집한 AI 뉴스 ${total}건을 최신순으로 모아 봅니다.`}
          </p>
        </div>
        <div className="flex items-start gap-4">
          <CollectNewsButton />
          <div className="flex flex-col items-end gap-2">
            <UserButton />
            {/* 모바일에서는 min-h-11로 탭 영역을 확보하고, 음수 마진으로 글자의
                오른쪽 정렬은 그대로 유지한다. */}
            <div className="-mr-2 flex items-center sm:mr-0">
              <Link
                href="/news"
                className="inline-flex min-h-11 items-center px-2 text-xs text-slate-500 transition hover:text-slate-900 sm:min-h-0 sm:px-1.5"
              >
                뉴스 목록
              </Link>
              <Link
                href="/categories"
                className="inline-flex min-h-11 items-center px-2 text-xs text-slate-500 transition hover:text-slate-900 sm:min-h-0 sm:px-1.5"
              >
                카테고리 관리
              </Link>
            </div>
          </div>
        </div>
      </header>

      {total === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-sm text-slate-600">
            아직 수집된 뉴스가 없습니다. 위의 &apos;뉴스 가져오기&apos;를 눌러보세요.
          </p>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
            TechCrunch · The Verge에 지난 24시간 동안 올라온 AI 기사를 모읍니다.
            몇 초 걸립니다.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <NewsCard key={article.id} article={article} />
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} basePath="/dashboard" />
        </>
      )}
    </main>
  );
}
