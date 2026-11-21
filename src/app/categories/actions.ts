"use server";

import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { categories } from "@/db/schema";
import { isCategoryColor, type CategoryColor } from "@/lib/category-colors";

export type ActionState = { ok: boolean; message?: string };

async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) {
    throw new Error("로그인이 필요합니다.");
  }
  return userId;
}

function readForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const colorRaw = String(formData.get("color") ?? "slate");
  const color: CategoryColor = isCategoryColor(colorRaw) ? colorRaw : "slate";
  return { name, description, color };
}

/** Postgres 유니크 제약 위반(23505)인지 확인 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

function revalidate() {
  revalidatePath("/categories");
  revalidatePath("/news");
}

export async function createCategory(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const userId = await requireUserId();
  const { name, description, color } = readForm(formData);

  if (!name) {
    return { ok: false, message: "카테고리 이름을 입력하세요." };
  }

  try {
    await db.insert(categories).values({
      userId,
      name,
      description: description || null,
      color,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, message: `'${name}' 카테고리가 이미 있습니다.` };
    }
    throw error;
  }

  revalidate();
  return { ok: true, message: `'${name}' 카테고리를 추가했습니다.` };
}

export async function updateCategory(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const userId = await requireUserId();
  const id = String(formData.get("id") ?? "");
  const { name, description, color } = readForm(formData);

  if (!id) {
    return { ok: false, message: "수정할 카테고리를 찾을 수 없습니다." };
  }
  if (!name) {
    return { ok: false, message: "카테고리 이름을 입력하세요." };
  }

  try {
    const updated = await db
      .update(categories)
      .set({
        name,
        description: description || null,
        color,
        updatedAt: new Date(),
      })
      .where(and(eq(categories.id, id), eq(categories.userId, userId)))
      .returning({ id: categories.id });

    if (updated.length === 0) {
      return { ok: false, message: "수정할 카테고리를 찾을 수 없습니다." };
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, message: `'${name}' 카테고리가 이미 있습니다.` };
    }
    throw error;
  }

  revalidate();
  return { ok: true, message: "카테고리를 수정했습니다." };
}

export async function deleteCategory(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const userId = await requireUserId();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { ok: false, message: "삭제할 카테고리를 찾을 수 없습니다." };
  }

  // articles.category_id는 ON DELETE SET NULL이므로 기사는 '미분류'로 남는다.
  const deleted = await db
    .delete(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)))
    .returning({ name: categories.name });

  if (deleted.length === 0) {
    return { ok: false, message: "삭제할 카테고리를 찾을 수 없습니다." };
  }

  revalidate();
  return {
    ok: true,
    message: `'${deleted[0].name}' 카테고리를 삭제했습니다. 해당 기사는 '미분류'로 이동했습니다.`,
  };
}
