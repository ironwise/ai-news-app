import { UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { listArticles } from "@/db/queries";
import { signInPathFor } from "@/lib/redirect-url";
import { NewsCard } from "@/app/news/_components/NewsCard";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

export default async function DashboardPage() {
  // 데이터에 접근하는 이 지점에서 직접 보호한다 (경로 매칭에 의존하지 않음).
  const { userId } = await auth();
  if (!userId) {
    redirect(signInPathFor("/dashboard"));
  }

  // 필터 없이 전체를 가져온다. 카테고리 이름·색은 listArticles의 leftJoin으로
  // 함께 오고, 정렬은 published_at desc(없으면 fetched_at desc)다.
  const articles = await listArticles(userId);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
          <p className="mt-1 text-sm text-slate-500">
            수집한 AI 뉴스 {articles.length}건을 최신순으로 모아 봅니다.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <UserButton />
          <div className="flex items-center gap-3">
            <Link
              href="/news"
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              뉴스 목록
            </Link>
            <Link
              href="/categories"
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              카테고리 관리
            </Link>
          </div>
        </div>
      </header>

      {articles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-sm text-slate-600">
            아직 수집된 뉴스가 없습니다.{" "}
            <Link href="/news" className="text-slate-900 underline underline-offset-4">
              뉴스 목록
            </Link>
            에서 &apos;뉴스 가져오기&apos;를 눌러보세요.
          </p>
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
