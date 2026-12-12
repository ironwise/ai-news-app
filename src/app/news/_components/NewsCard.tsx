"use client";

import { useActionState, useState } from "react";

import { deleteArticle, type ActionState } from "../actions";
import type { ArticleListItem } from "@/db/queries";
import { badgeClass } from "@/lib/category-colors";
import { SOURCE_LABELS } from "@/lib/rss";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; url: string | null }
  | { kind: "error"; message: string };

const INITIAL_DELETE_STATE: ActionState = { ok: true };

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
  const [saveState, setSaveState] = useState<SaveState>(
    article.notionPageId
      ? { kind: "saved", url: article.notionPageUrl }
      : { kind: "idle" },
  );
  // 삭제는 외부 API 없이 DB만 만지므로 Server Action이다 — 성공하면 revalidate가
  // 목록을 다시 읽어 카드가 사라진다 (낙관적으로 미리 지우지 않는다).
  const [deleteState, deleteAction, deleting] = useActionState(
    deleteArticle,
    INITIAL_DELETE_STATE,
  );

  async function saveToNotion() {
    setSaveState({ kind: "saving" });
    try {
      const response = await fetch("/api/notion/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: article.id }),
      });
      const body = await response.json();

      if (!response.ok) {
        setSaveState({
          kind: "error",
          message:
            body?.error ?? `저장에 실패했습니다 (HTTP ${response.status}).`,
        });
        return;
      }

      setSaveState({ kind: "saved", url: body?.url ?? null });
    } catch (error) {
      setSaveState({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "저장 중 오류가 발생했습니다.",
      });
    }
  }

  const saved = saveState.kind === "saved";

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
      {/* 메타 줄과 삭제 버튼을 한 줄에 둔다 — 절대 위치 대신 flex로 나누어야
          배지가 여러 줄로 접혀도 버튼 아래로 파고들지 않는다. */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
            {SOURCE_LABELS[article.source] ?? article.source}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-medium ring-1 ${badgeClass(article.categoryColor)}`}
          >
            {article.categoryName ?? "미분류"}
          </span>
          <span className="text-slate-400">
            {formatDate(article.publishedAt)}
          </span>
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

        {/* 파괴적 동작이므로 실행 전에 무엇이 지워지는지 한국어로 확인받는다. */}
        <form
          action={async (formData) => {
            const confirmed = window.confirm(
              `'${title}'\n\n이 뉴스를 삭제할까요? 되돌릴 수 없습니다.`,
            );
            if (!confirmed) return;
            await deleteAction(formData);
          }}
          className="shrink-0"
        >
          <input type="hidden" name="id" value={article.id} />
          {/* 아이콘만 있는 컨트롤이므로 상태는 aria-label로 말한다.
              모바일 탭 영역은 size-11(44px), 데스크톱은 size-8로 돌아간다. */}
          <button
            type="submit"
            disabled={deleting}
            aria-label={deleting ? "삭제 중" : "뉴스 삭제"}
            className="-mt-1 -mr-1 inline-flex size-11 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 sm:-mt-0.5 sm:-mr-0.5 sm:size-8"
          >
            <span aria-hidden className="text-base leading-none">
              {deleting ? "…" : "×"}
            </span>
          </button>
        </form>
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
              <span
                aria-hidden
                className="mt-1.5 size-1 shrink-0 rounded-full bg-slate-400"
              />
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
          saveState.url ? (
            <a
              href={saveState.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-11 items-center rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 sm:min-h-0"
            >
              저장됨 ↗
            </a>
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 sm:min-h-0">
              저장됨
            </span>
          )
        ) : (
          <button
            type="button"
            onClick={saveToNotion}
            disabled={saveState.kind === "saving"}
            className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 sm:min-h-0"
          >
            {saveState.kind === "saving" ? "저장 중…" : "뉴스 저장"}
          </button>
        )}
      </div>

      {saveState.kind === "error" && (
        <p className="mt-2 text-xs leading-relaxed text-rose-600">
          {saveState.message}
        </p>
      )}

      {/* 삭제 성공은 카드가 사라지는 것으로 보이므로, 실패했을 때만 이유를 남긴다. */}
      {deleteState.message && !deleteState.ok && (
        <p className="mt-2 text-xs leading-relaxed text-rose-600">
          {deleteState.message}
        </p>
      )}
    </article>
  );
}
