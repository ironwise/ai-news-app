import Link from "next/link";

import type { Category } from "@/db/schema";
import { dotClass } from "@/lib/category-colors";
import { newsHref } from "@/lib/news-filter";

type Props = {
  categories: Category[];
  counts: {
    byCategory: Map<string, number>;
    uncategorized: number;
    total: number;
  };
  /** 현재 선택된 필터 — undefined면 '전체' */
  active?: string;
  /** 적용된 검색어 — 탭을 옮겨도 유지되도록 주소에 함께 싣는다 */
  keyword?: string;
};

function tabClass(selected: boolean): string {
  return selected
    ? "border-slate-900 bg-slate-900 text-white"
    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400";
}

export function CategoryTabs({ categories, counts, active, keyword }: Props) {
  return (
    <nav className="flex flex-wrap gap-2">
      <Link
        href={newsHref("/news", { keyword })}
        className={`rounded-full border px-3.5 py-1.5 text-sm transition ${tabClass(active === undefined)}`}
      >
        전체 <span className="opacity-60">{counts.total}</span>
      </Link>

      {categories.map((category) => {
        const count = counts.byCategory.get(category.id) ?? 0;
        const selected = active === category.id;
        return (
          <Link
            key={category.id}
            href={newsHref("/news", { category: category.id, keyword })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition ${tabClass(selected)}`}
          >
            <span
              className={`size-2 rounded-full ${dotClass(category.color)}`}
            />
            {category.name} <span className="opacity-60">{count}</span>
          </Link>
        );
      })}

      {counts.uncategorized > 0 && (
        <Link
          href={newsHref("/news", { category: "uncategorized", keyword })}
          className={`rounded-full border px-3.5 py-1.5 text-sm transition ${tabClass(active === "uncategorized")}`}
        >
          미분류 <span className="opacity-60">{counts.uncategorized}</span>
        </Link>
      )}
    </nav>
  );
}
