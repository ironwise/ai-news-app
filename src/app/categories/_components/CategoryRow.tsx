"use client";

import { useActionState, useState } from "react";

import { CategoryForm } from "./CategoryForm";
import { deleteCategory, type ActionState } from "../actions";
import { badgeClass } from "@/lib/category-colors";

const initialState: ActionState = { ok: true };

type Props = {
  category: {
    id: string;
    name: string;
    description: string | null;
    color: string;
  };
  articleCount: number;
};

export function CategoryRow({ category, articleCount }: Props) {
  const [editing, setEditing] = useState(false);
  const [state, deleteAction, pending] = useActionState(
    deleteCategory,
    initialState,
  );

  if (editing) {
    return (
      <li className="rounded-lg border border-slate-300 bg-white p-4">
        <CategoryForm category={category} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${badgeClass(category.color)}`}
            >
              {category.name}
            </span>
            <span className="text-xs text-slate-500">
              기사 {articleCount}건
            </span>
          </div>
          <p className="mt-2 text-sm break-keep text-slate-600">
            {category.description ?? (
              <span className="break-keep text-slate-500">
                분류 기준 설명이 없습니다. 설명을 추가하면 분류가 정확해집니다.
              </span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            수정
          </button>
          <form
            action={async (formData) => {
              const ok = window.confirm(
                articleCount > 0
                  ? `'${category.name}'을 삭제하면 이 카테고리의 기사 ${articleCount}건은 '미분류'로 이동합니다. 삭제할까요?`
                  : `'${category.name}' 카테고리를 삭제할까요?`,
              );
              if (!ok) return;
              await deleteAction(formData);
            }}
          >
            <input type="hidden" name="id" value={category.id} />
            <button
              type="submit"
              disabled={pending}
              className="rounded-md border border-rose-200 px-3 py-1.5 text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              {pending ? "삭제 중…" : "삭제"}
            </button>
          </form>
        </div>
      </div>

      {state.message && !state.ok && (
        <p className="mt-2 text-sm break-keep text-rose-600">{state.message}</p>
      )}
    </li>
  );
}
