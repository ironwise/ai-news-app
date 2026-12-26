"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  SEARCH_KEYWORD_MAX_LENGTH,
  newsHref,
  normalizeSearchKeyword,
} from "@/lib/news-filter";

type Props = {
  /** 검색 결과를 보여 줄 경로 — "/news" 또는 "/dashboard" */
  basePath: string;
  /** 적용된 검색어 — 주소(`?q=`)에서 온 값이고 입력창의 초기값이다 */
  keyword?: string;
  /** 검색어를 바꿀 때도 함께 유지할 카테고리 필터 (`/news`) */
  category?: string;
  /**
   * 검색 결과 건수. 주면 상태 줄이 건수를 함께 말한다.
   * 페이지 헤더가 이미 건수를 말하는 화면(`/dashboard`)에서는 주지 않는다.
   */
  resultCount?: number;
};

/**
 * 기사 목록의 키워드 검색. 입력 중인 글자만 로컬 state로 들고, **확정된 검색어는
 * 주소(`?q=`)에만** 둔다 — 카테고리 탭과 같은 규칙이라 새로고침·뒤로 가기·북마크가
 * 그대로 동작한다.
 *
 * `<form>`으로 감싸 Enter와 '검색' 버튼이 같은 경로로 제출되게 한다.
 * 제출할 때 `page`를 넘기지 않으므로 검색 결과는 항상 1페이지부터 보인다.
 */
export function NewsSearch({
  basePath,
  keyword,
  category,
  resultCount,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState(keyword ?? "");

  function submit(next?: string) {
    startTransition(() =>
      router.push(newsHref(basePath, { category, keyword: next })),
    );
  }

  return (
    <div>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          // 서버와 같은 정규화를 거쳐 공백만 입력한 경우를 '검색 해제'로 만든다.
          submit(normalizeSearchKeyword(draft));
        }}
        className="flex w-full max-w-md gap-2"
      >
        <input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={SEARCH_KEYWORD_MAX_LENGTH}
          aria-label="키워드 검색"
          placeholder="제목·요약에서 키워드 검색"
          className="w-full flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
        />
        <button
          type="submit"
          disabled={isPending}
          className="min-h-11 shrink-0 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:min-h-0"
        >
          {isPending ? "검색 중…" : "검색"}
        </button>
      </form>

      {keyword && !isPending && (
        <p className="mt-2 text-xs break-keep text-slate-500">
          {resultCount === undefined
            ? `'${keyword}'로 검색 중`
            : `'${keyword}' 검색 결과 ${resultCount}건`}{" "}
          <button
            type="button"
            onClick={() => {
              setDraft("");
              submit(undefined);
            }}
            className="text-xs text-slate-500 underline transition hover:text-slate-900"
          >
            검색 해제
          </button>
        </p>
      )}
    </div>
  );
}
