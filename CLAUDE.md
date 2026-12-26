# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 명령어

```bash
npm run dev          # 개발 서버 (http://localhost:3000)
npm run build        # 프로덕션 빌드
npm run lint         # ESLint (flat config, 인자 없이 실행)
npx tsc --noEmit     # 타입 체크 — package.json 스크립트에 없으므로 직접 실행
npm run db:push      # 스키마를 Neon에 반영 (DATABASE_URL 필요)
npm run db:studio    # Drizzle Studio
npm run db:verify    # DB 불변식 검증 — 키 없이 실행 가능
```

**테스트 프레임워크는 없다.** 단위/통합 테스트 러너가 설치되어 있지 않으므로 "테스트를
실행해달라"는 요청에는 `npm run db:verify` + 타입 체크 + 린트가 현재 가진 전부다.

환경변수는 `.env.example`에 전부 있다 (`DATABASE_URL` · Clerk 2개 · `ANTHROPIC_API_KEY` ·
`NOTION_TOKEN`/`NOTION_DATABASE_ID`). 검증 수단 중 **키가 전혀 필요 없는 것은
`lint`·`tsc --noEmit`·`db:verify`** 이고, `db:push`/`db:studio`는 `DATABASE_URL`을,
`dev`에서 수집까지 돌려보려면 나머지 전부를 요구한다.

`npm run db:verify`는 `scripts/db-verify.mjs`가 **`drizzle/` 안의 `.sql`을 파일명 순서대로
전부 읽어** 인메모리 Postgres(PGlite)에 올리고 중복 방지·기사 보존·사용자 격리·
번역 전 저장·가공 큐(재시도 상한)를 검증한다.
`src/db/schema.ts`를 수정하면 `npx drizzle-kit generate`로 SQL을 다시 만들어야
이 검증이 최신 스키마를 보게 된다.

## 기능 개발 워크플로우 — `/news-workflow`

새 기능은 이 저장소의 슬래시 명령 **`/news-workflow [브랜치이름]`**
(`.claude/commands/news-workflow.md`)으로 시작한다. 브랜치 생성부터 main 병합까지
7단계를 순서대로 진행한다:

1. `git status` 확인 — main이 아니면 경고하고 이동 여부를 묻는다
2. 인자로 받은 이름으로 브랜치 생성. 이름이 없으면 어떤 기능인지 묻고
   영어 소문자-하이픈(kebab-case) 이름을 제안한다
3. 이 파일(`CLAUDE.md`)의 기술 스택·컨벤션을 요약해 안내
4. 사용자가 **'완료'** 또는 **'done'** 이라고 할 때까지 개발 대기
5. 변경 파일 목록(`git diff --stat`)을 보여주고 커밋 메시지를 제안 → 확인 후 커밋
6. main으로 이동해 병합. **충돌은 임의로 해결하지 않고** 파일 목록과 해결 방법만 알린다
7. 브랜치·기능·변경 파일·커밋 메시지로 작업 요약

커밋 전에는 반드시 사용자 확인을 받고, `git push`는 명시적으로 요청받을 때만 한다.

## Next.js 16 주의

`AGENTS.md`(Next.js가 `next dev`에서 자동 생성·재삽입하는 블록)의 지시가 유효하다 —
이 버전은 학습 데이터와 API·관례가 다를 수 있으므로 **코드를 쓰기 전에
`node_modules/next/dist/docs/` 의 해당 가이드를 읽어라.** 이 저장소에서 이미 드러난 차이:

| 차이                                       | 이 저장소의 대응                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `middleware` 규칙 deprecated               | 파일명이 **`src/proxy.ts`** (내용은 `clerkMiddleware()`)                                                                                          |
| `cacheComponents: true` (`next.config.ts`) | `auth()`를 쓰는 **모든 페이지에 `export const instant = false`** 가 필요하다. 없으면 프리렌더가 깨진다                                            |
| Tailwind 4                                 | PostCSS 대신 `next.config.ts`의 turbopack `*.css` → `@tailwindcss/turbopack` 로더 규칙                                                            |
| `error.tsx` 프롭이 `reset` → **`retry`**   | `error`도 `Error`가 아닌 `unknown`이다. `reset`은 재조회 없이 리렌더만 하므로 쿼리 실패 복구에는 `retry()`를 쓴다 (`src/app/dashboard/error.tsx`) |

## 아키텍처

단일 Next.js App Router 앱. 외부 의존 4개 — Clerk(로그인) · Neon/Drizzle(DB) ·
Claude API(번역·요약·분류) · Notion API(아카이빙). 각 외부 서비스는 `src/lib/` 또는
`src/db/`의 모듈 하나에 격리되어 있고, 라우트는 그 모듈만 호출한다.

제품 요구사항과 설계 결정의 **근거**는 `PRD.md`에, 설정 절차는 `README.md`에,
화면 스타일 규칙은 `ui.md`에 있다.
동작을 바꾸기 전에 PRD 4장(확정된 제품 결정 D1~D4)을 확인하라.

### 인증 — 경로 매칭에 의존하지 않는다

`src/proxy.ts`는 Clerk 인증 컨텍스트만 주입하고 **아무것도 보호하지 않는다.**
보호는 데이터에 접근하는 지점마다 `auth()`로 직접 한다 (매처 패턴이 실제 라우팅과
어긋나 리소스가 노출되는 것을 막기 위함, PRD FR-1.4).

따라서 새 페이지·라우트·Server Action을 추가할 때:

1. `const { userId } = await auth()` 로 시작하고, 없으면 페이지는 리다이렉트 /
   API는 `401` + 한국어 메시지를 반환한다.
2. **모든 DB 쿼리의 where 절에 `userId` 조건을 예외 없이 포함한다.**
3. 페이지라면 `export const instant = false` 를 선언한다.

로그인 UI는 **루트(`/`)의 Clerk 모달 하나**다. 보호된 페이지는 직접 `/sign-in`으로
보내지 말고 `redirect(signInPathFor("/news"))` → `/?redirect_url=/news` 로 보낸다.
루트는 그 값을 `sanitizeRedirectPath()`로 통과시킨 뒤에만 쓴다 (단일 슬래시 경로만 허용 —
`//evil.com` 류 open redirect 방지, `src/lib/redirect-url.ts`). **`/sign-in`·`/sign-up`
라우트는 쓰이지 않아 보이지만 지우지 마라** — 이메일 인증 링크·소셜 콜백·비밀번호
재설정처럼 Clerk이 전체 페이지로 돌려보내는 흐름의 착지점이다.

### 목록 화면의 필터 상태 — 주소에만 둔다

목록 화면의 필터는 카테고리(`?category=`, `/news`) · 키워드 검색(`?q=`, 양쪽) ·
페이지(`?page=`, `/dashboard`) 셋이고, **클라이언트 state로 들고 있지 않는다** —
새로고침·뒤로 가기·북마크가 그대로 동작해야 한다. 읽기(`normalizeSearchKeyword()`)와
쓰기(`newsHref(basePath, { category, keyword, page })`)는 `src/lib/news-filter.ts`에
모여 있으니 **링크를 직접 문자열로 조립하지 마라.** 한 값을 바꿔도 나머지가 유지되는
것이 이 모듈의 존재 이유다 — 탭을 옮겨도 검색어가 남고, 페이지를 넘겨도 검색이
풀리지 않는다 (`CategoryTabs` · `Pagination`이 모두 이 함수를 쓴다).

빈 값과 **1페이지는 쿼리에서 뺀다.** 그래서 필터를 바꾸는 링크는 `page`를 그냥
생략하면 1페이지로 돌아간다 — 검색 결과가 2페이지밖에 없는데 `?page=5`가 남아
빈 화면이 되는 일을 막는 장치다.

검색창(`NewsSearch`)만 **입력 중인 글자**를 로컬 state로 들고, 제출(Enter · '검색')
시점에 `router.push`로 주소에 확정한다. `basePath`를 받아 두 화면이 같은 컴포넌트를
쓴다. 이 모듈은 클라이언트 컴포넌트도 import하므로 DB에 의존하지 않는 순수 모듈로
유지한다.

### 쓰기 경로 — Server Action인가 API 라우트인가

DB만 만지는 쓰기는 **Server Action**(`src/app/categories/actions.ts`), 외부 API를
호출하는 쓰기는 **라우트 핸들러**(`src/app/api/...`)다. 이 구분을 유지하라.

- Server Action은 던지지 않고 `ActionState = { ok, message? }` 를 돌려주고, 폼은
  `useActionState`로 그 문구를 그대로 보여준다. 유니크 위반은 Postgres 코드 `23505`로
  판별해 한국어 메시지로 바꾼다 (`isUniqueViolation`).
- 카테고리를 바꾸면 `/categories`와 `/news` **둘 다** `revalidatePath` 한다 — 뉴스 화면의
  탭과 배지가 같은 데이터를 쓴다.
- API 라우트는 응답 타입을 **export**하고 (`CollectNewsResult`) 클라이언트 컴포넌트가
  그것을 import해 쓴다. 상태 표시 문구는 서버가 아니라 클라이언트에서 조립한다.
- 기사처럼 사용자 소유 리소스를 받는 라우트는 `id`만 믿지 말고 `userId`와 함께 조회해
  소유권을 확인한 뒤 진행한다 (`api/notion/save`).

### DB — 제약 두 개가 요구사항을 보장한다

`src/db/schema.ts`의 두 제약은 장식이 아니라 제품 요구사항의 구현체다. 제거하면
애플리케이션 로직이 아니라 요구사항이 깨진다.

- `UNIQUE(user_id, guid)` → 재수집 시 중복 방지 (수집 라우트의 사전 조회 + `onConflictDoNothing` 과 짝)
- `category_id ... ON DELETE SET NULL` → 카테고리를 삭제해도 기사는 남고 '미분류'가 된다

`src/db/index.ts`의 `db`는 **지연 초기화 Proxy**다. `next build`가 모듈을 평가할 때
`DATABASE_URL`을 요구하면 빌드가 깨지므로, 실제 쿼리 시점에 처음 연결한다.
`db`를 모듈 최상위에서 호출하는 코드를 쓰지 마라.

`categoryId === null` 이 '미분류'다. 별도 레코드가 없으므로 목록 쿼리는 `leftJoin`,
필터 값은 문자열 `"uncategorized"`로 표현된다 (`src/db/queries.ts`).

목록 필터는 `ArticleFilter = { category?, keyword? }` 하나로 받고, 조건은
**`articleFilterCondition()` 한 곳에서만** 만든다 (`categoryCondition()` +
`searchCondition()`). `listArticles`·`countArticles`가 이 함수를 공유하니 필터
의미가 어긋나지 않게 거기만 고쳐라. 키워드는 `title_ko`·`summary_ko`뿐 아니라
**원문 제목·발췌까지 `ilike`로 본다** — 번역이 아직 없는 기사도 찾혀야 한다.
사용자 입력은 `escapeLikePattern()`을 거치므로 `%`·`_`가 와일드카드가 되지 않는다.
탭 건수(`countArticlesByCategory(userId, keyword?)`)도 같은 검색 범위에서 세야
탭 숫자와 보이는 목록이 어긋나지 않는다.

`listArticles(userId, filter?, slice?)`의 세 번째 인자가 페이지네이션 구간이다
(주지 않으면 전체). 마지막 페이지를 알아야 범위 밖 `?page=`를 되돌릴 수 있으므로
**건수는 `countArticles()`로 따로 센다.** 현재 페이지를 나눈 화면은 `/dashboard`
(9장)뿐이고 `/news`는 전체를 한 번에 보여 준다.

신규 사용자의 기본 카테고리 6개는 마이그레이션이 아니라 **첫 페이지 조회 때
`getOrSeedCategories()`가 심는다** (`DEFAULT_CATEGORIES`, `src/db/queries.ts`).
카테고리를 읽는 페이지는 `listCategories()` 대신 이 함수를 써야 빈 화면이 안 나온다.
이 상수의 `description`은 분류 프롬프트에 그대로 들어가므로 문구를 가볍게 바꾸지 마라.

### 수집 파이프라인 — 두 단계

**수집(RSS)과 가공(Claude)은 분리된 두 라우트다.** 버튼(`CollectNewsButton`)이
`collect`를 한 번, 그다음 `analyze`를 **큐가 빌 때까지 반복** 호출한다.
설계의 핵심은 **부분 실패를 전체 실패로 만들지 않는 것**이다 (PRD 9.3).

#### 1단계 — 수집 (`src/app/api/news/collect/route.ts`)

피드 → 기간 필터 → 중복 제외 → 벌크 저장.

- 피드는 `Promise.allSettled` 로 병렬 수집, 실패한 피드는 에러 메시지만 모아 계속 진행
- **지난 24시간**(`COLLECT_WINDOW_HOURS`, 롤링 윈도우)에 발행된 기사만 저장한다.
  발행일이 없는 기사는 기간을 확인할 수 없어 제외하고 `outOfWindow`로 센다
- `ITEMS_PER_FEED`(30)는 1차 필터가 아니라 **피드가 비정상적으로 길 때의 안전장치**다
- 저장 시 `title_ko`·`summary_ko`는 비워 둔다 → 이 행들이 2단계의 작업 큐가 된다
- 응답은 항상 `{ fetched, outOfWindow, created, skipped, windowHours, errors }`

#### 2단계 — 가공 (`src/app/api/news/analyze/route.ts`)

저장된 기사를 Claude로 번역·요약·분류해 **UPDATE**한다. 이 라우트는
**한 배치(`BATCH_SIZE` 8건)만 처리하고 끝낸다** — 전부 처리하려 들면 20건이
`maxDuration`을 넘기고, 넘기는 순간 그 요청의 작업이 통째로 사라진다.

- 큐 조건은 `src/db/queries.ts`의 `pendingCondition()` 한 곳에 있다:
  `title_ko IS NULL AND analysis_attempts < MAX_ANALYSIS_ATTEMPTS`.
  이 조건을 쓰는 `listPendingArticles()`와 `countPendingArticles()`가 어긋나지 않게
  거기만 고쳐라
- 결과는 **건별로** `saveAnalysis()` / `markAnalysisFailed()`로 저장한다.
  전체를 트랜잭션으로 묶지 마라 — 한 건의 실패가 나머지 7건의 결과를 되돌린다
- 실패는 `analysis_attempts`를 올리고 이유를 `analysis_error`에 남긴다. 상한에 닿으면
  큐에서 빠지므로 **발췌가 깨진 기사에 유료 호출이 무한 반복되지 않는다**
- 응답은 `{ picked, analyzed, failed, remaining, errors }`. **`remaining`이 루프의
  종료 조건**이므로 처리 후에 다시 센 값이어야 한다
- 클라이언트는 매 배치 뒤 `router.refresh()` 해서 카드가 차례로 한국어로 바뀌게 한다

`title_ko`/`summary_ko`가 null일 수 있으므로, 이 값을 쓰는 곳은 **예외 없이
원문으로 떨어뜨린다** (`NewsCard`의 `titleKo ?? originalTitle`, `notion.ts`의
`displayTitle()`/`displaySummary()`). null을 그대로 렌더하거나 Notion에 보내지 마라.
원문으로 떨어진 카드는 이유를 함께 보여 준다 — `analysis_error`가 없으면 '번역 대기',
있으면 '번역 실패' + 한국어 이유. 둘을 구분하지 않으면 사용자는 번역이 영원히 오지
않는다는 것을 알 수 없다.

피드 목록은 `src/lib/rss.ts`의 `FEED_SOURCES` 상수다 (UI에서 추가 불가). `guid`는
`guid → id → link` 순으로 고르고, 발췌는 피드마다 본문 필드 이름이 달라
(`content:encoded` / `content` / `summary` / `contentSnippet`) 전부 받아 **가장 긴 것**을
HTML 제거 후 1,500자로 자른다.

### Claude 호출 (`src/lib/claude.ts`)

- 기사 1건당 **1회 호출**로 번역·요약·분류를 함께 받는다. 호출 수를 줄이고 요약과
  분류가 같은 맥락에서 나오게 하려는 의도이므로 분리하지 마라.
- 구조화 출력은 `messages.parse` + `zodOutputFormat(ArticleAnalysis)`.
- 모델 교체 지점은 `MODEL` 상수 **한 곳**이다 (비용 민감 시 `claude-haiku-4-5`).
- `claude-opus-5`는 `budget_tokens`를 지원하지 않아 400이 난다 → `thinking` 파라미터를
  넣지 말고 `output_config.effort`("low")를 쓴다.
- 분류 프롬프트는 **사용자 카테고리의 `description`을 그대로 삽입한다.** 분류 정확도는
  프롬프트 문구보다 이 설명에 더 좌우된다.
- `resolveCategoryId()`는 모델이 돌려준 이름을 DB와 대조해 id로 바꾸고, **목록에 없으면
  조용히 `null`(미분류)로 떨어뜨린다.** LLM 출력을 그대로 신뢰하지 않는다는 원칙이므로
  여기서 새 카테고리를 만들거나 예외를 던지도록 바꾸지 마라.

### Notion 저장 (`src/lib/notion.ts`)

- Notion API `2025-09-03`부터 DB 안의 페이지 부모가 **데이터 소스**다. `NOTION_DATABASE_ID`에
  데이터베이스 id가 오면 데이터 소스를 조회하고, 데이터 소스 id가 직접 와서 404가 나면
  그 값을 그대로 쓴다. 결과는 모듈 레벨에 캐시된다.
- **속성이 기대와 달라도 저장은 성공해야 한다** (PRD FR-6.7 — 설정 실수가 가장 흔한 실패).
  제목 속성은 이름 무관하게 **타입으로** 찾고, 나머지는 `PROPERTY_CANDIDATES`의
  이름 후보·허용 타입에 하나라도 맞으면 그 타입에 맞는 값으로 채우고(select / multi_select /
  rich_text, date / rich_text) 전부 어긋나면 건너뛴다. 사용자마다 같은 뜻의 속성을
  다른 이름('발행일' vs '날짜')과 다른 타입으로 만들기 때문이다.
- 저장은 **멱등**이다. `notion_page_id`가 이미 있으면 그대로 반환한다.

### 에러 메시지

사용자에게 보이는 모든 문구는 **한국어**다. 외부 서비스 에러는 각 lib의
`describeClaudeError()` / `describeNotionError()`에서 원인별 한국어 메시지로 바꿔 올린다
(인증 실패 / 레이트 리밋 / 연결 누락 / 속성 불일치 등). raw 에러나 영어 메시지를
UI로 흘리지 마라.

### 화면 스타일 — `ui.md`

JSX에 클래스를 쓰기 전에 **`ui.md`를 읽어라.** 색·타이포·반지름·간격 토큰과
주요 컴포넌트(페이지 헤더, 카테고리 바, 뉴스 카드, 버튼, 빈 상태, 폼, 상태 문구)의
클래스 조합이 거기 정리되어 있다. 값은 임의로 고르지 말고 그 조합을 재사용한다.

핵심만 옮기면: 스타일은 Tailwind 유틸리티로 쓰고 `globals.css`에는 폰트 변수와
한국어 줄바꿈(`word-break: keep-all`) 외에 규칙을 추가하지 않는다 · 팔레트는
`slate` 하나에 카테고리 색·`emerald`(성공)·`rose`(오류)뿐이다 · 다크 모드(`dark:`)는
지원하지 않는다 · 토스트 대신 컨트롤 옆 작은 문구로 상태를 알린다.

### 카테고리 색상

`src/lib/category-colors.ts`에 7색의 Tailwind 클래스 **문자열 전체가 나열**되어 있다.
Tailwind가 정적 추출할 수 있어야 하므로 `bg-${color}-100` 같은 동적 조립을 쓰지 마라.
색을 추가하려면 `CATEGORY_COLORS`와 두 클래스 맵에 모두 넣어야 한다.
UI에서는 이 맵을 직접 읽지 말고 `badgeClass()` / `dotClass()`만 호출한다.

## 범위 밖 (의도적으로 빼둔 것)

다음은 누락이 아니라 v1에서 제외한 결정이다. 요청받지 않았다면 추가하지 마라.
원문 페이지 크롤링(RSS 발췌만 사용) · 자동 주기 수집(cron) · 피드 소스 관리 UI ·
기사 북마크/읽음 표시 · 카테고리 변경 시 기존 기사 재분류.
우선순위는 PRD 11장 로드맵에 있다.

키워드 검색은 `/news`와 `/dashboard` **양쪽에 추가되어 범위 안**이다
(`?q=`, `src/lib/news-filter.ts`). 카테고리 탭은 `/news`에만, 페이지네이션은
`/dashboard`에만 있다 — 이 차이는 의도된 것이다.
