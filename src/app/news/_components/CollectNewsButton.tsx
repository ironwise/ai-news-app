"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AnalyzeNewsResult } from "@/app/api/news/analyze/route";
import type { CollectNewsResult } from "@/app/api/news/collect/route";

/** 가공 배치를 몇 번까지 반복 호출할지 — 큐가 줄지 않는 상황에서의 안전장치 */
const MAX_ANALYZE_ROUNDS = 20;

/** 여러 배치에 걸친 가공 결과의 누적 */
type AnalyzeTotals = {
  analyzed: number;
  failed: number;
  errors: string[];
};

type Status =
  | { kind: "idle" }
  | { kind: "collecting" }
  | { kind: "analyzing"; done: number; total: number }
  | {
      kind: "done";
      collect: CollectNewsResult;
      analyze: AnalyzeTotals;
      // 수집은 됐지만 가공 호출이 끊긴 경우의 이유
      analyzeError: string | null;
    }
  | { kind: "error"; message: string };

/** 상태 문구는 서버가 아니라 여기서 조립한다 (라우트는 건수만 돌려준다). */
function summarizeCollect(result: CollectNewsResult): string {
  if (result.created > 0) {
    const parts = [`새 뉴스 ${result.created}건을 가져왔습니다.`];
    if (result.skipped > 0)
      parts.push(`이미 있던 ${result.skipped}건은 건너뜀.`);
    return parts.join(" ");
  }
  if (result.skipped > 0) {
    return `새로운 뉴스가 없습니다. (${result.skipped}건 모두 이미 수집됨)`;
  }
  // 피드에는 기사가 있었지만 전부 기간 밖이었던 경우 — 이유를 알려 준다.
  if (result.outOfWindow > 0) {
    return `지난 ${result.windowHours}시간 안에 올라온 기사가 없습니다. (기간 밖 ${result.outOfWindow}건 제외)`;
  }
  return `지난 ${result.windowHours}시간 안에 올라온 기사가 없습니다.`;
}

function summarizeAnalyze(totals: AnalyzeTotals): string | null {
  if (totals.analyzed === 0 && totals.failed === 0) return null;
  const parts: string[] = [];
  if (totals.analyzed > 0) {
    parts.push(`${totals.analyzed}건을 한국어로 번역·요약했습니다.`);
  }
  if (totals.failed > 0) {
    parts.push(`${totals.failed}건은 처리하지 못했습니다.`);
  }
  return parts.join(" ");
}

async function postJson(path: string) {
  const response = await fetch(path, { method: "POST" });
  const body = await response.json();
  return { response, body };
}

export function CollectNewsButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const running =
    status.kind === "collecting" || status.kind === "analyzing" || isPending;

  async function handleClick() {
    setStatus({ kind: "collecting" });

    // 1단계 — RSS 수집. 여기서 실패하면 가공할 것도 없다.
    let collect: CollectNewsResult;
    try {
      const { response, body } = await postJson("/api/news/collect");

      // 피드 일부가 실패하면 502와 함께 건수도 함께 오므로, 건수가 있으면 결과로 본다.
      if (!response.ok && !("fetched" in body)) {
        setStatus({
          kind: "error",
          message:
            body?.error ?? `요청이 실패했습니다 (HTTP ${response.status}).`,
        });
        return;
      }
      collect = body as CollectNewsResult;
    } catch (error) {
      setStatus({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "요청 중 오류가 발생했습니다.",
      });
      return;
    }

    // 수집된 기사를 먼저 원문 카드로 보여 준다 — 번역은 뒤따라 채워진다.
    router.refresh();

    // 2단계 — 번역·요약·분류. 한 요청이 한 배치만 처리하므로 큐가 빌 때까지 반복한다.
    const totals: AnalyzeTotals = { analyzed: 0, failed: 0, errors: [] };
    let analyzeError: string | null = null;
    let done = 0;
    let total = 0;

    for (let round = 0; round < MAX_ANALYZE_ROUNDS; round += 1) {
      setStatus({ kind: "analyzing", done, total });

      let result: AnalyzeNewsResult;
      try {
        const { response, body } = await postJson("/api/news/analyze");
        if (!response.ok) {
          analyzeError =
            body?.error ??
            `번역·요약에 실패했습니다 (HTTP ${response.status}).`;
          break;
        }
        result = body as AnalyzeNewsResult;
      } catch (error) {
        analyzeError =
          error instanceof Error
            ? error.message
            : "번역·요약 중 오류가 발생했습니다.";
        break;
      }

      totals.analyzed += result.analyzed;
      totals.failed += result.failed;
      totals.errors.push(...result.errors);

      done += result.picked;
      total = done + result.remaining;
      setStatus({ kind: "analyzing", done, total });

      // 배치가 끝날 때마다 새로고침해 카드가 차례로 한국어로 바뀌게 한다.
      router.refresh();

      if (result.remaining === 0) break;

      // 한 배치가 전멸했다면 기사 문제가 아니라 키·한도 같은 공통 원인이다.
      // 남은 큐에 같은 호출을 더 쏟지 않고 멈춘다 (다음 클릭에서 다시 시도된다).
      if (result.analyzed === 0 && result.failed > 0) {
        analyzeError =
          "번역·요약이 계속 실패해 중단했습니다. 원인을 확인한 뒤 다시 시도하세요.";
        break;
      }
    }

    setStatus({ kind: "done", collect, analyze: totals, analyzeError });
    startTransition(() => router.refresh());
  }

  const collectErrors =
    status.kind === "done" ? status.collect.errors : ([] as string[]);
  const analyzeErrors =
    status.kind === "done" ? status.analyze.errors : ([] as string[]);
  const allErrors = [...collectErrors, ...analyzeErrors];

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={running}
        className="inline-flex min-h-11 items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:min-h-0"
      >
        {running && (
          <span
            aria-hidden
            className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white"
          />
        )}
        {running ? "가져오는 중…" : "뉴스 가져오기"}
      </button>

      {status.kind === "collecting" && (
        <p className="text-xs break-keep text-slate-500">
          지난 24시간의 RSS를 읽는 중입니다. 몇 초 걸립니다.
        </p>
      )}

      {status.kind === "analyzing" && (
        <p className="text-xs break-keep text-slate-500">
          {status.total > 0
            ? `Claude가 번역·요약하는 중입니다… ${status.done}/${status.total}건`
            : "Claude가 번역·요약하는 중입니다…"}
        </p>
      )}

      {status.kind === "done" && !isPending && (
        <div className="max-w-sm text-right">
          <p className="text-xs break-keep text-slate-600">
            {summarizeCollect(status.collect)}
          </p>
          {summarizeAnalyze(status.analyze) && (
            <p className="text-xs break-keep text-slate-600">
              {summarizeAnalyze(status.analyze)}
            </p>
          )}
          {status.analyzeError && (
            <p className="text-xs break-keep text-rose-600">
              {status.analyzeError}
            </p>
          )}
          {allErrors.length > 0 && (
            <details className="mt-1 text-left">
              <summary className="cursor-pointer text-xs text-rose-600">
                오류 {allErrors.length}건 보기
              </summary>
              <ul className="mt-1 space-y-1 text-xs break-keep text-rose-600">
                {allErrors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {status.kind === "error" && (
        <p className="max-w-sm text-right text-xs break-keep text-rose-600">
          {status.message}
        </p>
      )}
    </div>
  );
}
