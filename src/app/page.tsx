import { SignInButton, SignUpButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import {
  DEFAULT_AFTER_SIGN_IN,
  sanitizeRedirectPath,
} from "@/lib/redirect-url";

// 로그인 사용자별로 내용이 달라지는 페이지 — 프리렌더 대상이 아니다.
export const instant = false;

type HomePageProps = {
  searchParams: Promise<{ redirect_url?: string | string[] }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const { userId } = await auth();
  const { redirect_url } = await searchParams;

  // 보호된 페이지에서 튕겨온 경우 그 경로로 돌려보낸다. 검증을 통과하지 못한
  // 값(외부 URL 등)은 버리고 기본 경로를 쓴다.
  const afterSignIn =
    sanitizeRedirectPath(redirect_url) ?? DEFAULT_AFTER_SIGN_IN;

  if (userId) {
    redirect(afterSignIn);
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-bold tracking-tight">AI 뉴스 수집기</h1>
        <p className="mt-3 text-sm leading-relaxed break-keep text-slate-600">
          TechCrunch와 The Verge의 AI 뉴스를 모아 Claude가 한국어로 요약하고
          카테고리별로 정리합니다. 마음에 드는 기사는 Notion에 바로 저장하세요.
        </p>
        <p className="mt-4 text-xs break-keep text-slate-500">
          뉴스를 보려면 로그인이 필요합니다.
        </p>
      </div>

      {/*
        로그인·가입 모두 모달로 처리한다. 페이지를 떠나지 않으므로 랜딩의 설명을
        그대로 둔 채 인증만 끝낼 수 있다.
        /sign-in·/sign-up 페이지는 지우지 않았다 — 이메일 인증 링크, 소셜 로그인
        콜백, 비밀번호 재설정처럼 Clerk이 전체 페이지로 돌려보내는 흐름의 착지점이다.
      */}
      <div className="flex w-full max-w-xs flex-col gap-3">
        <SignInButton
          mode="modal"
          forceRedirectUrl={afterSignIn}
          signUpForceRedirectUrl={afterSignIn}
        >
          <button
            type="button"
            className="rounded-md bg-slate-900 px-4 py-2.5 text-center text-sm font-medium text-white transition hover:bg-slate-800"
          >
            로그인
          </button>
        </SignInButton>
        <SignUpButton
          mode="modal"
          forceRedirectUrl={afterSignIn}
          signInForceRedirectUrl={afterSignIn}
        >
          <button
            type="button"
            className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            계정 만들기
          </button>
        </SignUpButton>
      </div>
    </main>
  );
}
