"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { FetchNewsResult } from "@/app/api/news/fetch/route";

type Status =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; result: FetchNewsResult }
  | { kind: "error"; message: string };

function summarize(result: FetchNewsResult): string {
  if (result.created > 0) {
    const parts = [`새 뉴스 ${result.created}건을 가져왔습니다.`];
    if (result.skipped > 0) parts.push(`이미 있던 ${result.skipped}건은 건너뜀.`);
    if (result.failed > 0) parts.push(`${result.failed}건 실패.`);
    return parts.join(" ");
  }
  if (result.skipped > 0 && result.failed === 0) {
    return `새로운 뉴스가 없습니다. (${result.skipped}건 모두 이미 수집됨)`;
  }
  if (result.failed > 0) {
    return `${result.failed}건 처리에 실패했습니다.`;
  }
  return "가져올 뉴스가 없습니다.";
}

export function FetchNewsButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const running = status.kind === "running" || isPending;

  async function handleClick() {
    setStatus({ kind: "running" });
    try {
      const response = await fetch("/api/news/fetch", { method: "POST" });
      const body = await response.json();

      if (!response.ok && !("fetched" in body)) {
        setStatus({
          kind: "error",
          message: body?.error ?? `요청이 실패했습니다 (HTTP ${response.status}).`,
        });
        return;
      }

      const result = body as FetchNewsResult;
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
        className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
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
          RSS를 읽고 Claude가 번역·요약하는 중입니다. 30초 정도 걸립니다.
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
