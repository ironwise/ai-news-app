"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import { deleteArticle as deleteArticleRow } from "@/db/queries";

export type ActionState = { ok: boolean; message?: string };

/**
 * 기사 한 건을 삭제한다 (외부 API를 부르지 않는 DB 전용 쓰기 → Server Action).
 * 던지지 않고 `ActionState`를 돌려주며, 카드가 그 문구를 그대로 보여 준다.
 *
 * 주의: 중복 방지는 `UNIQUE(user_id, guid)` 행의 존재 여부로만 판단하므로,
 * 수집 기간(지난 24시간) 안의 기사를 지우면 다음 '뉴스 가져오기'에서 다시 들어온다.
 */
export async function deleteArticle(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { userId } = await auth();
  if (!userId) {
    return { ok: false, message: "로그인이 필요합니다." };
  }

  const id = String(formData.get("id") ?? "");
  if (!id) {
    return { ok: false, message: "삭제할 뉴스를 찾을 수 없습니다." };
  }

  let deleted: boolean;
  try {
    deleted = await deleteArticleRow(userId, id);
  } catch (error) {
    // id가 uuid 형식이 아니거나(22P02) 연결이 끊기면 던져진다 — 에러 화면으로
    // 번지지 않게 카드 안의 한국어 문구로 돌려주고, 원본은 서버 로그에 남긴다.
    console.error("기사 삭제 실패", error);
    return {
      ok: false,
      message: "뉴스를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  if (!deleted) {
    return { ok: false, message: "삭제할 뉴스를 찾을 수 없습니다." };
  }

  // 두 목록 화면이 같은 기사를 보여 준다 — 어느 쪽에서 지웠든 둘 다 갱신한다.
  revalidatePath("/news");
  revalidatePath("/dashboard");

  return { ok: true };
}
