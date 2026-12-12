"use client";

import { useActionState } from "react";

import { createCategory, updateCategory, type ActionState } from "../actions";
import { CATEGORY_COLORS, dotClass } from "@/lib/category-colors";

const initialState: ActionState = { ok: true };

type Props = {
  /** 값이 있으면 수정 폼, 없으면 추가 폼 */
  category?: {
    id: string;
    name: string;
    description: string | null;
    color: string;
  };
  onDone?: () => void;
};

export function CategoryForm({ category, onDone }: Props) {
  const isEdit = Boolean(category);
  const [state, formAction, pending] = useActionState(
    isEdit ? updateCategory : createCategory,
    initialState,
  );

  return (
    <form
      action={async (formData) => {
        await formAction(formData);
      }}
      className="space-y-3"
      key={category?.id ?? "new"}
    >
      {isEdit && <input type="hidden" name="id" value={category!.id} />}

      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            이름
          </span>
          <input
            name="name"
            defaultValue={category?.name ?? ""}
            required
            maxLength={40}
            placeholder="예: 모델/연구"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            분류 기준 설명{" "}
            <span className="font-normal text-slate-400">
              — Claude가 이 설명을 보고 기사를 분류합니다
            </span>
          </span>
          <input
            name="description"
            defaultValue={category?.description ?? ""}
            maxLength={300}
            placeholder="예: 새로운 AI 모델 공개, 연구 논문, 벤치마크 결과"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
          />
        </label>
      </div>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-slate-600">
          색상
        </legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_COLORS.map((color) => (
            <label key={color} className="cursor-pointer">
              <input
                type="radio"
                name="color"
                value={color}
                defaultChecked={(category?.color ?? "slate") === color}
                className="peer sr-only"
              />
              <span
                className={`block size-7 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-slate-900 ${dotClass(color)}`}
                title={color}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "저장 중…" : isEdit ? "수정 저장" : "카테고리 추가"}
        </button>
        {isEdit && onDone && (
          <button
            type="button"
            onClick={onDone}
            className="text-sm text-slate-500 hover:text-slate-900"
          >
            취소
          </button>
        )}
        {state.message && (
          <span
            className={`text-sm ${state.ok ? "text-emerald-600" : "text-rose-600"}`}
          >
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
