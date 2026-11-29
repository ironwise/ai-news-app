"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { CollectNewsResult } from "@/app/api/news/collect/route";

type Status =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; result: CollectNewsResult }
  | { kind: "error"; message: string };

/** 상태 문구는 서버가 아니라 여기서 조립한다 (라우트는 건수만 돌려준다). */
function summarize(result: CollectNewsResult): string {
  if (result.created > 0) {
    const parts = [`새 뉴스 ${result.created}건을 가져왔습니다.`];
    if (result.skipped > 0) parts.push(`이미 있던 ${result.skipped}건은 건너뜀.`);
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

export function CollectNewsButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const running = status.kind === "running" || isPending;

  async function handleClick() {
    setStatus({ kind: "running" });
    try {
      const response = await fetch("/api/news/collect", { method: "POST" });
      const body = await response.json();

      // 피드 일부가 실패하면 502와 함께 건수도 함께 오므로, 건수가 있으면 결과로 본다.
      if (!response.ok && !("fetched" in body)) {
        setStatus({
          kind: "error",
          message: body?.error ?? `요청이 실패했습니다 (HTTP ${response.status}).`,
        });
        return;
      }

      const result = body as CollectNewsResult;
      setStatus({ kind: "done", result });
      startTransition(() => router.refresh());
    } catch (error) {
      setStatus({
        kind: "error",
        message:
          error instanceof Error ? error.message : "요청 중 오류가 발생했습니다.",
      });
    }
  }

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

      {running && (
        <p className="text-xs text-slate-500">
          지난 24시간의 RSS를 읽는 중입니다. 몇 초 걸립니다.
        </p>
      )}

      {status.kind === "done" && !isPending && (
        <div className="max-w-sm text-right">
          <p className="text-xs text-slate-600">{summarize(status.result)}</p>
          {status.result.errors.length > 0 && (
            <details className="mt-1 text-left">
              <summary className="cursor-pointer text-xs text-rose-600">
                오류 {status.result.errors.length}건 보기
              </summary>
              <ul className="mt-1 space-y-1 text-xs text-rose-600">
                {status.result.errors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {status.kind === "error" && (
        <p className="max-w-sm text-right text-xs text-rose-600">
          {status.message}
        </p>
      )}
    </div>
  );
}
