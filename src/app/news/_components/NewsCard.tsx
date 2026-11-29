"use client";

import { useState } from "react";

import type { ArticleListItem } from "@/db/queries";
import { badgeClass } from "@/lib/category-colors";
import { SOURCE_LABELS } from "@/lib/rss";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; url: string | null }
  | { kind: "error"; message: string };

function formatDate(date: Date | null): string {
  if (!date) return "날짜 미상";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function NewsCard({ article }: { article: ArticleListItem }) {
  const [state, setState] = useState<SaveState>(
    article.notionPageId
      ? { kind: "saved", url: article.notionPageUrl }
      : { kind: "idle" },
  );

  async function saveToNotion() {
    setState({ kind: "saving" });
    try {
      const response = await fetch("/api/notion/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: article.id }),
      });
      const body = await response.json();

      if (!response.ok) {
        setState({
          kind: "error",
          message: body?.error ?? `저장에 실패했습니다 (HTTP ${response.status}).`,
        });
        return;
      }

      setState({ kind: "saved", url: body?.url ?? null });
    } catch (error) {
      setState({
        kind: "error",
        message:
          error instanceof Error ? error.message : "저장 중 오류가 발생했습니다.",
      });
    }
  }

  const saved = state.kind === "saved";

  // 번역·요약은 수집 이후의 단계에서 채워지므로, 그 전에는 원문으로 떨어뜨린다.
  // 제목이 원문으로 바뀌면 바로 아래 원문 제목 줄은 같은 내용이 되므로 생략한다.
  const title = article.titleKo ?? article.originalTitle;
  const summary = article.summaryKo ?? article.originalExcerpt;
  const isSummaryExcerpt = article.summaryKo === null;

  // 가공 전·실패를 구분해 알려 준다 — 원문으로 떨어진 카드의 이유가 보이지 않으면
  // 사용자는 번역이 영원히 안 오는 것인지 알 수 없다.
  const awaitingAnalysis = article.titleKo === null;
  const analysisFailed = awaitingAnalysis && article.analysisError !== null;

  return (
    <article className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
          {SOURCE_LABELS[article.source] ?? article.source}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 font-medium ring-1 ${badgeClass(article.categoryColor)}`}
        >
          {article.categoryName ?? "미분류"}
        </span>
        <span className="text-slate-400">{formatDate(article.publishedAt)}</span>
        {awaitingAnalysis && (
          <span
            className={`rounded-full px-2 py-0.5 font-medium ring-1 ${badgeClass(
              analysisFailed ? "rose" : "slate",
            )}`}
          >
            {analysisFailed ? "번역 실패" : "번역 대기"}
          </span>
        )}
      </div>

      {/* break-words: 좁은 화면에서 끊기지 않는 긴 영문 토큰이 카드를 넘지 않게 한다 */}
      <h2 className="text-base font-bold leading-snug break-words text-slate-900">
        {title}
      </h2>
      {article.titleKo !== null && (
        <p className="mt-1 text-xs leading-relaxed break-words text-slate-400">
          {article.originalTitle}
        </p>
      )}

      {summary ? (
        // 발췌로 떨어진 경우는 길이가 제각각이라 카드 높이가 튀지 않게 줄 수를 제한한다.
        <p
          className={`mt-3 text-sm leading-relaxed text-slate-700 ${
            isSummaryExcerpt ? "line-clamp-4" : ""
          }`}
        >
          {summary}
        </p>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-slate-500">
          요약이 아직 없습니다.
        </p>
      )}

      {analysisFailed && (
        <p className="mt-2 text-xs leading-relaxed text-rose-600">
          번역·요약 실패: {article.analysisError}
        </p>
      )}

      {article.keyPoints.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {article.keyPoints.map((point, index) => (
            <li
              key={index}
              className="flex gap-2 text-sm leading-relaxed text-slate-600"
            >
              <span aria-hidden className="mt-1.5 size-1 shrink-0 rounded-full bg-slate-400" />
              {point}
            </li>
          ))}
        </ul>
      )}

      {/* 액션 줄은 모바일에서 min-h-11로 탭 영역을 확보한다(sm 이상은 기존 높이). */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
        <a
          href={article.url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-11 items-center text-sm text-slate-500 underline-offset-4 transition hover:text-slate-900 hover:underline sm:min-h-0"
        >
          원문 보기 ↗
        </a>

        {saved ? (
          state.url ? (
            <a
              href={state.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-11 items-center rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 sm:min-h-0"
            >
              Notion에 저장됨 ↗
            </a>
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 sm:min-h-0">
              Notion에 저장됨
            </span>
          )
        ) : (
          <button
            type="button"
            onClick={saveToNotion}
            disabled={state.kind === "saving"}
            className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 sm:min-h-0"
          >
            {state.kind === "saving" ? "저장 중…" : "Notion 저장"}
          </button>
        )}
      </div>

      {state.kind === "error" && (
        <p className="mt-2 text-xs leading-relaxed text-rose-600">
          {state.message}
        </p>
      )}
    </article>
  );
}
