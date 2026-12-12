import Link from "next/link";

import { newsHref, type NewsFilterParams } from "@/lib/news-filter";

type Props = {
  page: number;
  totalPages: number;
  /** 페이지 번호를 붙일 경로 — 예: "/dashboard" */
  basePath: string;
  /**
   * 페이지를 넘겨도 유지해야 하는 필터(검색어 등).
   * 2페이지로 갔더니 검색이 풀리는 일이 없도록 모든 링크에 함께 싣는다.
   */
  filter?: Omit<NewsFilterParams, "page">;
};

/** 현재 페이지 기준 앞뒤로 함께 보여줄 번호 수 */
const SIBLING_COUNT = 2;

/**
 * 첫·마지막 페이지와 현재 주변 번호만 남기고 접는다 —
 * 100쪽 중 50쪽이면 `1 … 48 49 50 51 52 … 100`.
 * 기사는 계속 쌓이므로 페이지 수가 늘어도 줄이 넘치지 않게 한다.
 * 번호가 이어지는 자리에는 생략 기호를 넣지 않는다.
 */
function pageItems(page: number, totalPages: number): (number | "gap")[] {
  const around: number[] = [];
  for (let n = page - SIBLING_COUNT; n <= page + SIBLING_COUNT; n++) {
    around.push(n);
  }

  const visible = [...new Set([1, ...around, totalPages])]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);

  const items: (number | "gap")[] = [];
  let previous = 0;
  for (const n of visible) {
    if (previous > 0 && n - previous > 1) items.push("gap");
    items.push(n);
    previous = n;
  }
  return items;
}

const STEP_BASE =
  "inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium transition sm:min-h-0";

const NUMBER_BASE =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border px-3 py-1.5 text-sm transition sm:min-h-0 sm:min-w-0";

function Step({
  href,
  label,
  enabled,
}: {
  href: string;
  label: string;
  enabled: boolean;
}) {
  // 비활성은 숨기지 않고 자리를 지킨 채 흐리게 둔다 (ui.md §4.4).
  return enabled ? (
    <Link href={href} className={`${STEP_BASE} text-slate-700 hover:bg-slate-50`}>
      {label}
    </Link>
  ) : (
    <span aria-disabled className={`${STEP_BASE} text-slate-700 opacity-60`}>
      {label}
    </span>
  );
}

export function Pagination({ page, totalPages, basePath, filter }: Props) {
  if (totalPages <= 1) return null;

  // 1페이지는 쿼리에서 빠진다 (newsHref) — 같은 화면에 주소가 두 개 생기지 않게.
  const hrefFor = (target: number) =>
    newsHref(basePath, { ...filter, page: target });

  return (
    <nav
      aria-label="페이지 이동"
      className="mt-8 flex flex-wrap items-center justify-center gap-2"
    >
      {/* '처음'·'끝'도 1페이지·마지막 페이지에서는 갈 곳이 없으므로 같이 비활성이다. */}
      <Step href={hrefFor(1)} label="처음" enabled={page > 1} />
      <Step
        href={hrefFor(page - 1)}
        label="이전"
        enabled={page > 1}
      />

      {pageItems(page, totalPages).map((item, index) =>
        item === "gap" ? (
          <span
            key={`gap-${index}`}
            aria-hidden
            className="px-1 text-sm text-slate-400"
          >
            …
          </span>
        ) : (
          <Link
            key={item}
            href={hrefFor(item)}
            aria-label={`${item}페이지`}
            aria-current={item === page ? "page" : undefined}
            className={`${NUMBER_BASE} ${
              item === page
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
            }`}
          >
            {item}
          </Link>
        ),
      )}

      <Step
        href={hrefFor(page + 1)}
        label="다음"
        enabled={page < totalPages}
      />
      <Step
        href={hrefFor(totalPages)}
        label="끝"
        enabled={page < totalPages}
      />
    </nav>
  );
}
