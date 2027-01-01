"use client";

import { UserButton } from "@clerk/nextjs";
import { useSyncExternalStore } from "react";

/**
 * 하이드레이션이 끝났는지만 알려 주는 스토어.
 *
 * React는 하이드레이션 중에는 `getServerSnapshot`(false)을, 끝난 뒤에는
 * `getSnapshot`(true)을 읽는다. 값이 바뀔 일이 없으므로 `subscribe`는 아무것도
 * 구독하지 않는다. 세 함수 모두 컴포넌트 밖에 두어 참조가 고정되게 한다.
 */
const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * 헤더 오른쪽의 계정 버튼 (ui.md §4.1) — Clerk `<UserButton />`을 **하이드레이션이
 * 끝난 뒤에만** 렌더한다.
 *
 * `UserButton`은 clerk-js가 로드된 뒤에야 자기 DOM 노드를 그린다
 * (`@clerk/react`의 `clerk.loaded && <ClerkHostRenderer />`). 그런데 그 `loaded`는
 * React state가 아니라 싱글턴의 getter라서, clerk-js가 하이드레이션보다 먼저
 * 끝나면 **서버는 아무것도 안 그렸는데 클라이언트의 첫 렌더는 div를 하나 더
 * 그린다.** 그러면 React가 뒤따르는 형제('뉴스 목록'·'카테고리 관리' 링크)를
 * Clerk의 div 자리에 맞추려다 hydration mismatch를 내고 트리를 다시 만든다.
 * 서버에서는 어떻게 해도 이 노드가 나오지 않으므로, 첫 렌더를 양쪽 모두 같은
 * 빈 자리로 맞추고 그 뒤에 바꿔 끼우는 쪽이 유일하게 어긋나지 않는다.
 * (`fallback` 프롭은 해결책이 아니다 — 로딩 중 자리만 채울 뿐 Clerk의 div는
 * 여전히 클라이언트에서만 추가된다.)
 *
 * 빈 자리는 아바타와 같은 28px(`size-7`)을 차지하되 아무것도 그리지 않는다 —
 * 회색 스켈레톤을 쓰지 않는다는 규칙(ui.md §1 원칙 4) 때문이고, 크기를 맞춰 둬야
 * 버튼이 나타날 때 헤더가 밀리지 않는다.
 */
export function AccountButton() {
  const hydrated = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  if (!hydrated) {
    return <div className="size-7" aria-hidden />;
  }

  return <UserButton />;
}
