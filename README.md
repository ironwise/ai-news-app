# AI 뉴스 수집기

TechCrunch와 The Verge의 AI 섹션 RSS를 수집해, Claude가 한국어로 번역·요약하고
카테고리별로 분류해 카드로 보여주는 앱입니다. 마음에 드는 기사는 Notion에 저장할 수 있습니다.

> 제품 요구사항·설계 결정 근거·검증 현황은 **[PRD.md](./PRD.md)** 를 참고하세요.

## 기능

- Clerk 로그인 (로그인하지 않으면 뉴스를 볼 수 없습니다)
- '뉴스 가져오기' 버튼으로 RSS 수집 → Claude가 기사당 한 번의 호출로 번역·요약·분류
- 카테고리별 필터링, 카테고리 추가/수정/삭제
- 키워드 검색 — 한국어 제목·요약과 원문 제목·발췌를 함께 찾으므로 번역 전 기사도 걸린다
- 기사 카드의 '뉴스 저장' 버튼으로 Notion 데이터베이스에 아카이빙 (저장되면 '저장됨'으로 바뀐다)
- 화면 두 개 — `/news`는 카테고리 필터와 전체 목록, `/dashboard`는 최신순 9장씩 페이지.
  검색은 양쪽에 있고, 필터 상태는 주소(`?category=` · `?q=` · `?page=`)로만 표현된다

## 기술 스택

| 역할           | 사용 기술                                             |
| -------------- | ----------------------------------------------------- |
| 프레임워크     | Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 |
| 로그인         | Clerk                                                 |
| 데이터베이스   | Neon (Postgres) + Drizzle ORM                         |
| 번역·요약·분류 | Claude API (`claude-opus-5`, 구조화 출력)             |
| Notion 저장    | Notion 공식 API (`@notionhq/client`)                  |

## 설정

### 1. 클론

```bash
git clone https://github.com/ironwise/ai-news-app.git
cd ai-news-app
npm install
```

### 2. 환경변수

`.env.example`을 복사해 `.env.local`을 만들고 값을 채웁니다.

```bash
cp .env.example .env.local
```

| 변수                                | 발급 위치                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                      | [Neon 콘솔](https://console.neon.tech) → 프로젝트 → Connection string (**Pooled connection**) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | [Clerk 대시보드](https://dashboard.clerk.com) → 앱 → API Keys                                 |
| `CLERK_SECRET_KEY`                  | 위와 같은 화면                                                                                |
| `ANTHROPIC_API_KEY`                 | [Claude 콘솔](https://console.anthropic.com) → API Keys                                       |
| `NOTION_TOKEN`                      | 아래 Notion 설정 참고                                                                         |
| `NOTION_DATABASE_ID`                | 아래 Notion 설정 참고                                                                         |

### 3. 데이터베이스 테이블 생성

```bash
npm run db:push     # 스키마를 Neon에 반영
npm run db:studio   # (선택) 브라우저로 테이블 확인
```

`DATABASE_URL` 없이도 스키마와 쿼리 동작(중복 방지, 카테고리 삭제 시 기사 보존,
사용자별 분리)을 인메모리 Postgres로 검증할 수 있습니다:

```bash
npm run db:verify
```

이 스크립트가 필요 없으면 `scripts/db-verify.mjs`를 지우고
`npm uninstall -D @electric-sql/pglite`로 제거하면 됩니다.

### 4. Notion 설정

이 네 단계를 모두 해야 저장이 동작합니다. 특히 **3번을 빠뜨리면** `object_not_found`
오류가 납니다 — 통합을 만들어도 데이터베이스에 연결하지 않으면 접근 권한이 없습니다.

1. <https://www.notion.so/my-integrations> → **새 통합** 생성 → `Internal Integration Secret`을
   복사해 `NOTION_TOKEN`에 넣습니다.
2. Notion에서 저장용 **데이터베이스**를 만들고, 아래 속성을 만듭니다.

   | 속성 이름 (앞이 우선)        | 받아주는 타입                      | 필수                            |
   | ---------------------------- | ---------------------------------- | ------------------------------- |
   | (제목 속성)                  | `제목(Title)`                      | ✅ — 이름은 무엇이든 괜찮습니다 |
   | `원문 링크` · `링크` · `URL` | `URL` 또는 `텍스트`                | 선택                            |
   | `카테고리` · `분류`          | `선택` · `다중 선택` · `텍스트`    | 선택                            |
   | `출처` · `매체`              | `선택` · `다중 선택` · `텍스트`    | 선택                            |
   | `발행일` · `날짜`            | `날짜` 또는 `텍스트`(`YYYY-MM-DD`) | 선택                            |
   | `요약`                       | `텍스트(Text)`                     | 선택                            |

   제목 외의 속성은 **이름 후보와 타입이 하나라도 맞을 때** 채워지고, 전부 어긋나면
   조용히 건너뜁니다. 즉 속성을 하나도 안 만들어도 제목과 본문은 저장됩니다.
   후보와 타입 목록은 `src/lib/notion.ts`의 `PROPERTY_CANDIDATES` 한 곳에 있습니다.

3. 그 데이터베이스 페이지 우측 상단 `···` → **연결** → 1번에서 만든 통합을 추가합니다.
4. 데이터베이스 URL에서 ID를 꺼내 `NOTION_DATABASE_ID`에 넣습니다.

   ```
   https://www.notion.so/myworkspace/<32자리_hex_문자열>?v=...
                                      ^^^^^^^^^^^^^^^^^^ 이 부분
   ```

### 5. 실행

```bash
npm run dev          # http://localhost:3000
```

그 외 명령:

```bash
npm run build        # 프로덕션 빌드
npm run lint         # ESLint
npx tsc --noEmit     # 타입 체크
```

## 동작 방식

### 수집 파이프라인 — 두 단계

'뉴스 가져오기' 버튼 하나가 두 라우트를 순서대로 호출합니다. **RSS 수집**(`collect`)이
먼저 끝나 원문 카드가 바로 쌓이고, 그다음 **번역·요약·분류**(`analyze`)가 배치로
돌면서 카드를 차례로 한국어로 바꿉니다.

#### 1단계 — RSS 수집 (`POST /api/news/collect`)

1. 두 피드를 **병렬로** 가져옵니다 (`Promise.allSettled` — 한쪽이 죽어도 나머지는 진행).
2. **지난 24시간**에 발행된 기사만 남깁니다(지금으로부터 24시간). 발행일이 없는 기사는
   기간을 확인할 수 없어 제외하고, 제외 건수를 결과에 함께 알려 줍니다.
3. `(userId, guid)` 유니크 제약으로 **이미 수집한 기사를 걸러냅니다.** 버튼을 여러 번
   눌러도 같은 기사가 쌓이지 않습니다.
4. 원문 제목·발췌·작성자·발행일을 저장합니다. 한국어 제목·요약은 비어 있고, 카테고리는
   '미분류'입니다. 카드에는 그동안 원문 제목과 발췌가 표시됩니다.

#### 2단계 — 번역·요약·분류 (`POST /api/news/analyze`)

1. 아직 번역되지 않은 기사를 **최신순 8건씩** 집어 Claude에 넘깁니다 (기사 1건당 1회
   호출로 번역·요약·분류를 함께 받습니다, 동시 4건).
2. 성공한 기사는 **건별로 바로 저장**합니다. 한 건이 실패해도 나머지 7건의 결과는
   남습니다.
3. 응답의 `remaining`이 0이 아니면 버튼이 다음 배치를 다시 요청합니다. 진행 상황은
   `8/18`처럼 버튼 아래에 표시되고, 배치마다 목록이 갱신됩니다.
4. 실패한 기사는 **2회까지만** 재시도하고, 그 뒤로는 큐에서 빠집니다. 카드에 '번역 실패'
   배지와 한국어 이유가 표시됩니다. 번역을 기다리는 기사는 '번역 대기'입니다.

한 요청이 한 배치만 처리하는 이유는, 20건을 한 번에 돌리면 실행 시간 상한(60초)을 넘기고
그 순간 작업이 통째로 사라지기 때문입니다. 배치로 끊으면 중간에 탭을 닫아도 처리된
기사는 그대로 남고, 다음 '뉴스 가져오기'가 남은 큐를 이어서 처리합니다.

### 카테고리

- 처음 로그인하면 기본 카테고리 6개(모델/연구, 제품·서비스, 기업·투자, 정책·규제,
  인프라·반도체, 사회·윤리)가 자동으로 생성됩니다.
- 각 카테고리의 **'분류 기준 설명'이 Claude의 분류 프롬프트에 그대로 들어갑니다.**
  설명을 구체적으로 쓰면 분류가 정확해집니다.
- 카테고리를 추가/수정하면 **다음 수집부터** 반영됩니다. 이미 수집한 기사는 재분류하지
  않습니다.
- 카테고리를 삭제하면 그 카테고리의 기사는 사라지지 않고 '미분류'로 이동합니다
  (`ON DELETE SET NULL`).

## 비용

`claude-opus-5` 기준 입력 $5 / 출력 $25 per MTok. 기사 1건당 대략 입력 1.5K /
출력 0.5K 토큰이므로 **20건 수집에 약 $0.4**입니다.

더 저렴하게 쓰려면 `src/lib/claude.ts`의 `MODEL` 상수 한 줄만 바꾸면 됩니다
(예: `claude-haiku-4-5` — 입력 $1 / 출력 $5).

## 주요 파일

```
src/
  proxy.ts                          Clerk 라우트 보호 (Next 16의 middleware 후속)
  app/
    page.tsx                        로그인 화면 (로그인 상태면 /news로)
    news/page.tsx                   카드 그리드 + 카테고리 필터 + 키워드 검색
    categories/page.tsx             카테고리 관리
    categories/actions.ts           카테고리 CRUD (Server Actions)
    dashboard/page.tsx              대시보드 (수집 버튼 + 키워드 검색 + 9장씩 페이지)
    dashboard/error.tsx             조회 실패 시 retry()로 재조회
    api/news/collect/route.ts       1단계 — RSS 수집 (지난 24시간)
    api/news/analyze/route.ts       2단계 — 번역·요약·분류 (배치 UPDATE)
    api/notion/save/route.ts        Notion 저장
  db/schema.ts                      categories, articles 테이블
  db/queries.ts                     목록 조회(카테고리·키워드 필터), 기본 카테고리 시드
  lib/news-filter.ts                목록 필터의 주소 표현 (?category= · ?q= · ?page=)
  lib/rss.ts                        피드 정의 + 파싱/정규화 (수집 윈도우 상수)
  lib/claude.ts                     번역·요약·분류 (MODEL 상수)
  lib/notion.ts                     Notion 페이지 생성 (PROPERTY_CANDIDATES)
  lib/category-colors.ts            카테고리 7색 Tailwind 클래스
  lib/redirect-url.ts               로그인 후 복귀 경로 검증
```

## 알려진 제약

- RSS가 주는 **발췌만** 요약합니다 (원문 페이지를 크롤링하지 않음). TechCrunch 발췌는
  2~3문장이라 요약이 다소 짧고 간결합니다.
- 피드 목록은 `src/lib/rss.ts`에 하드코딩되어 있습니다 (UI에서 추가 불가).
- 자동 주기 수집(cron)은 없습니다 — 버튼으로만 수집합니다.

이 제약들을 언제 어떤 순서로 풀 계획인지는 [PRD.md의 향후 로드맵](./PRD.md#11-향후-로드맵)에
정리되어 있습니다.

## 사용한 플러그인

- **Frontend Design**: UI 디자인 품질 향상
- **commit-commands**: 깃 워크플로 자동화
