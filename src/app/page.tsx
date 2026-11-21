import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

export default async function HomePage() {
  const { userId } = await auth();

  if (userId) {
    redirect("/news");
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-bold tracking-tight">AI 뉴스 수집기</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          TechCrunch와 The Verge의 AI 뉴스를 모아 Claude가 한국어로 요약하고
          카테고리별로 정리합니다. 마음에 드는 기사는 Notion에 바로 저장하세요.
        </p>
      </div>
      <SignIn routing="hash" />
    </main>
  );
}
