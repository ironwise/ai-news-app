"use client";

import { useEffect } from "react";

/**
 * /dashboard 에러 경계. DB 조회 실패(Neon 중단, DATABASE_URL 누락 등)로
 * 영어 에러 화면이 뜨는 것을 막는다.
 *
 * Next 16은 `reset`이 아니라 `retry`를 넘긴다 — `reset`은 재조회 없이 리렌더만
 * 하므로 쿼리 실패에는 쓸모가 없다. `error`는 `Error`가 아닐 수 있어 `unknown`이고,
 * 프로덕션에서는 서버 에러 메시지가 일반 문구로 치환된다.
 *
 * 화면에는 한국어 고정 문구만 쓴다 (CLAUDE.md: raw 에러·영어 메시지를 UI로
 * 흘리지 않는다). 원본은 콘솔에만 남기고, 서버 로그와 맞출 수 있는 digest만 보여 준다.
 */
export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard]", error);
  }, [error]);

  const digest =
    error instanceof Error
      ? (error as Error & { digest?: string }).digest
      : undefined;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
      </header>

      <div className="rounded-xl border border-rose-200 bg-white px-6 py-16 text-center">
        <p className="text-sm break-keep text-rose-600">
          뉴스를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-4 inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 sm:min-h-0"
        >
          다시 시도
        </button>
        {digest && (
          <p className="mt-3 text-xs text-slate-500">오류 코드 {digest}</p>
        )}
      </div>
    </main>
  );
}
