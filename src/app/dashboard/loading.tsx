/**
 * /dashboard 로딩 fallback.
 *
 * 이 세그먼트는 `instant = false`라 네비게이션이 서버에서 블로킹된다. 이 파일이
 * 세그먼트의 Suspense fallback이 되어 클릭 직후 바로 뜬다(fallback은 프리페치된다).
 * 스켈레톤을 쓰지 않는 이유는 ui.md 원칙 4 — 상태는 글로 말한다.
 */
export default function DashboardLoading() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 lg:py-4">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
        <p className="mt-1 text-sm text-slate-500">
          수집한 AI 뉴스를 최신순으로 모아 봅니다.
        </p>
      </header>

      <p className="text-xs text-slate-500">뉴스를 불러오는 중입니다…</p>
    </main>
  );
}
