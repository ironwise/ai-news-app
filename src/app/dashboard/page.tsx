import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { countArticles, listArticles } from "@/db/queries";
import { normalizeSearchKeyword } from "@/lib/news-filter";
import { signInPathFor } from "@/lib/redirect-url";
import { AccountButton } from "@/app/_components/AccountButton";
import { CollectNewsButton } from "@/app/news/_components/CollectNewsButton";
import { NewsCard } from "@/app/news/_components/NewsCard";
import { NewsSearch } from "@/app/news/_components/NewsSearch";
import { Pagination } from "./_components/Pagination";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

/**
 * 한 페이지에 보여줄 카드 수 — lg(3열) 기준으로 꽉 찬 2줄.
 * 페이지네이션과 푸터까지 스크롤 없이 한 화면에 들어오는 수다 (ui.md §4.9).
 */
const PAGE_SIZE = 6;

type DashboardPageProps = {
  searchParams: Promise<{
    page?: string | string[];
    /** 키워드 검색어 */
    q?: string | string[];
  }>;
};

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  // 데이터에 접근하는 이 지점에서 직접 보호한다 (경로 매칭에 의존하지 않음).
  const { userId } = await auth();
  if (!userId) {
    redirect(signInPathFor("/dashboard"));
  }

  const { page: pageParam, q } = await searchParams;
  const requestedPage = Number(
    Array.isArray(pageParam) ? pageParam[0] : pageParam,
  );
  const keyword = normalizeSearchKeyword(q);

  // 마지막 페이지를 알아야 범위를 벗어난 ?page=를 되돌릴 수 있다.
  // 검색 중이면 검색 결과를 기준으로 센다 — 페이지 수가 결과에 맞아야 한다.
  const total = await countArticles(userId, { keyword });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // 제목 옆 배지는 '검색 결과'가 아니라 '수집해 둔 전체'를 말한다. 검색 중이 아니면
  // 같은 값이므로 쿼리를 한 번 더 돌리지 않는다.
  const collectedTotal = keyword ? await countArticles(userId) : total;

  // 숫자가 아니거나 범위를 벗어난 값은 빈 화면 대신 가장 가까운 페이지로 떨어뜨린다
  // (존재하지 않는 카테고리를 '전체'로 되돌리는 /news와 같은 태도).
  const page = Number.isInteger(requestedPage)
    ? Math.min(Math.max(requestedPage, 1), totalPages)
    : 1;

  // 카테고리 필터는 쓰지 않는다 (그 화면은 /news다). 카테고리 이름·색은
  // listArticles의 leftJoin으로 함께 오고, 정렬은 published_at desc
  // (없으면 fetched_at desc)다.
  const articles = await listArticles(
    userId,
    { keyword },
    { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
  );

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 lg:py-4">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 lg:mb-3 lg:flex-nowrap">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
            {/* 0건일 때는 아래 빈 상태 패널이 같은 말을 하므로 숨긴다. */}
            {collectedTotal > 0 ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                총 {collectedTotal}개의 뉴스
              </span>
            ) : null}
          </div>
          {/* 보유 전체 건수는 제목 옆 배지가 말하므로 여기서 반복하지 않는다
              (ui.md §4.10 — 건수를 두 번 말하지 않는다). 검색 중의 건수는 '보유
              전체'가 아니라 '검색 결과'라 주어가 다르므로 여기서 말한다. */}
          <p className="mt-1 text-sm text-slate-500">
            {keyword
              ? totalPages > 1
                ? `'${keyword}' 검색 결과 ${total}건 중 ${page}/${totalPages} 페이지입니다.`
                : `'${keyword}' 검색 결과 ${total}건입니다.`
              : totalPages > 1
                ? `수집한 AI 뉴스를 최신순으로 모아 봅니다. ${page}/${totalPages} 페이지입니다.`
                : "수집한 AI 뉴스를 최신순으로 모아 봅니다."}
          </p>
        </div>
        {/* lg에서는 세로 공간을 아끼려고 검색을 헤더 줄 안에 넣고, 좁은 화면에서는
            order-last + w-full로 헤더 아래 한 줄을 차지하게 한다.
            건수는 헤더가 이미 말하므로 resultCount를 주지 않는다 (상태 줄은 검색어와
            '검색 해제'만 보여 준다). key로 적용된 검색어가 바뀔 때 입력창을 다시 만든다. */}
        <div className="order-last w-full lg:order-none lg:w-80 lg:shrink-0">
          <NewsSearch
            key={keyword ?? ""}
            basePath="/dashboard"
            keyword={keyword}
          />
        </div>
        <div className="flex items-start gap-4">
          <CollectNewsButton />
          <div className="flex flex-col items-end gap-2">
            <AccountButton />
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
          {/* '아예 없음'과 '검색 결과 없음'은 다른 문구다 (/news와 같은 태도). */}
          {keyword ? (
            <>
              <p className="text-sm text-slate-600">
                &apos;{keyword}&apos;에 해당하는 뉴스가 없습니다.
              </p>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                제목과 요약에서 키워드를 찾습니다. 다른 키워드로 검색해 보세요.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                아직 수집된 뉴스가 없습니다. 위의 &apos;뉴스 가져오기&apos;를
                눌러보세요.
              </p>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                TechCrunch · The Verge에 지난 24시간 동안 올라온 AI 기사를
                모읍니다. 몇 초 걸립니다.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {articles.map((article) => (
              <NewsCard key={article.id} article={article} compact />
            ))}
          </div>
          {/* 페이지를 넘겨도 검색어가 풀리지 않도록 필터를 함께 넘긴다. */}
          <Pagination
            page={page}
            totalPages={totalPages}
            basePath="/dashboard"
            filter={{ keyword }}
          />
        </>
      )}
    </main>
  );
}
