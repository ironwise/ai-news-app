/**
 * /news 로딩 fallback.
 *
 * 이 세그먼트도 `instant = false`라 네비게이션이 서버에서 블로킹된다. 목록에 더해
 * 카테고리별 건수까지 세고 나서야 화면이 나오므로, 이 파일이 세그먼트의 Suspense
 * fallback이 되어 클릭 직후 바로 뜬다(fallback은 프리페치된다).
 * 스켈레톤을 쓰지 않는 이유는 ui.md 원칙 4 — 상태는 글로 말한다.
 */
export default function NewsLoading() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">AI 뉴스</h1>
        <p className="mt-1 text-sm text-slate-500">
          TechCrunch · The Verge에 지난 24시간 동안 올라온 AI 뉴스를 모읍니다.
        </p>
      </header>

      <p className="text-xs text-slate-500">뉴스를 불러오는 중입니다…</p>
    </main>
  );
}
