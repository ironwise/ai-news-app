import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk 인증 컨텍스트만 주입한다.
 *
 * 경로 매칭(createRouteMatcher)으로 보호하지 않는 이유: 매처 패턴이 Next.js의 실제
 * 라우팅과 어긋나면 보호해야 할 리소스가 그대로 노출될 수 있다. 그래서 보호는 데이터에
 * 접근하는 쪽(각 페이지와 API 라우트)에서 auth()로 직접 확인한다.
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    // _next 내부 파일과 정적 자산은 제외
    "/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
