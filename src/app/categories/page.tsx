import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { signInPathFor } from "@/lib/redirect-url";
import { AccountButton } from "@/app/_components/AccountButton";
import { CategoryForm } from "./_components/CategoryForm";
import { CategoryRow } from "./_components/CategoryRow";
import { countArticlesByCategory, getOrSeedCategories } from "@/db/queries";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

export default async function CategoriesPage() {
  // 데이터에 접근하는 이 지점에서 직접 보호한다 (경로 매칭에 의존하지 않음).
  // 로그인 UI는 모달 하나로 모았으므로 루트로 보낸다 — 거기서 모달을 띄우고
  // 로그인에 성공하면 이 경로로 되돌린다.
  const { userId } = await auth();
  if (!userId) {
    redirect(signInPathFor("/categories"));
  }

  const [categories, counts] = await Promise.all([
    getOrSeedCategories(userId),
    countArticlesByCategory(userId),
  ]);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div>
          <Link
            href="/news"
            className="text-sm text-slate-500 hover:text-slate-900"
          >
            ← 뉴스 목록
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            카테고리 관리
          </h1>
        </div>
        <AccountButton />
      </header>

      <section className="mb-8 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold">새 카테고리 추가</h2>
        <CategoryForm />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold">
          내 카테고리{" "}
          <span className="font-normal text-slate-500">
            ({categories.length}개)
          </span>
        </h2>
        <p className="mb-4 text-xs leading-relaxed text-slate-500">
          카테고리를 추가하거나 설명을 바꾸면 <strong>다음 수집부터</strong>{" "}
          분류에 반영됩니다. 이미 수집한 기사는 다시 분류되지 않습니다.
        </p>
        <ul className="space-y-3">
          {categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              articleCount={counts.byCategory.get(category.id) ?? 0}
            />
          ))}
        </ul>
        {counts.uncategorized > 0 && (
          <p className="mt-4 text-sm text-slate-500">
            미분류 기사 {counts.uncategorized}건이 있습니다.
          </p>
        )}
      </section>
    </main>
  );
}
