/**
 * 모든 화면 바닥에 붙는 푸터 (`layout.tsx`).
 *
 * `<body>`가 `flex flex-col`이고 각 페이지의 `<main>`이 `flex-1`이므로, 여기서
 * 따로 붙잡아 두지 않아도 내용이 짧은 페이지에서 화면 아래로 내려간다.
 *
 * 문구는 가운데 정렬한다 — 콘텐츠 폭이 화면마다 다른데(`max-w-6xl` 목록 ·
 * `max-w-4xl` 설정 · `max-w-md` 랜딩) 푸터는 하나뿐이라, 어느 쪽에 맞춰
 * 왼쪽 정렬하든 나머지 화면에서 어긋나 보인다.
 */
export function Footer() {
  return (
    <footer className="border-t border-slate-200">
      <div className="mx-auto w-full max-w-6xl px-6 py-6 lg:py-3">
        <p className="text-center text-xs text-slate-500">
          Copyright 2027 AI 뉴스 수집기. Powered by Claude.
        </p>
      </div>
    </footer>
  );
}
