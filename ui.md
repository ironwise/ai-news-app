# UI 가이드 — AI 뉴스 수집기

이 문서는 **AI 뉴스 수집기**의 화면을 만들 때 따르는 규칙이다.
스타일은 전부 **Tailwind CSS v4** 유틸리티로 작성하고, 별도 CSS 파일이나
컴포넌트 라이브러리는 쓰지 않는다. 전역 CSS는 `src/app/globals.css` 한 곳뿐이고
거기 있는 것은 **폰트 변수와 `word-break: keep-all` 둘뿐**이다 — 화면 전체에
예외 없이 걸리는 것만 여기 두고, 나머지는 전부 유틸리티로 쓴다.

아래의 클래스 문자열은 예시가 아니라 **현재 코드에서 쓰는 값**이다.
새 화면을 만들 때 임의의 값을 고르지 말고 여기 있는 조합을 재사용하라.

---

## 1. 원칙

1. **읽는 화면이다.** 기사 제목·요약이 주인공이고, 테두리·그림자·색은 그것을
   구분해 주는 보조 수단이다. 장식용 색면과 그라데이션을 쓰지 않는다.
2. **중립 회색 + 포인트 한 점.** 기본 팔레트는 `slate` 하나다. 색이 들어가는 곳은
   카테고리 배지/점, 성공(`emerald`), 오류(`rose`) 세 가지뿐이다.
3. **깊이는 한 단계만.** 회색 배경(`bg-slate-50`) 위에 흰 카드(`bg-white`)를 얹는
   2층 구조로 끝낸다. 카드 안에 또 카드를 넣지 않는다.
4. **상태는 글로 말한다.** 로딩·성공·실패를 아이콘이나 색만으로 표현하지 않고
   항상 한국어 문장을 함께 보여 준다.
5. **모든 사용자 문구는 한국어.** 영어 원문이나 raw 에러 메시지를 UI로 흘리지 않는다
   (외부 서비스 오류는 `src/lib/*`의 `describe*Error()`가 한국어로 바꿔 올린다).

---

## 2. 디자인 토큰

### 2.1 색

| 역할           | 클래스                                                 | 쓰는 곳                      |
| -------------- | ------------------------------------------------------ | ---------------------------- |
| 페이지 배경    | `bg-slate-50`                                          | `<body>` (layout.tsx)        |
| 표면           | `bg-white`                                             | 카드, 폼 패널, 선택 안 된 칩 |
| 본문 텍스트    | `text-slate-900`                                       | `<body>` 기본, 제목          |
| 본문(요약)     | `text-slate-700`                                       | 기사 요약                    |
| 보조 텍스트    | `text-slate-600`                                       | 리스트 항목, 라벨, 설명      |
| 흐린 텍스트    | `text-slate-500`                                       | 페이지 설명, 링크 기본색     |
| 글자 아닌 표시 | `text-slate-400`                                       | 아이콘, 불릿 점, 생략 기호   |
| 테두리         | `border-slate-200`                                     | 카드, 비활성 칩, 메타 구분선 |
| 카드 안 구분선 | `border-slate-100`                                     | 카드의 콘텐츠/액션 경계      |
| 입력 테두리    | `border-slate-300`                                     | input, 보조 버튼             |
| 강조(Primary)  | `bg-slate-900` / `hover:bg-slate-800`                  | 주요 버튼, 선택된 칩         |
| 성공           | `border-emerald-200 bg-emerald-50 text-emerald-700`    | 뉴스 저장 완료('저장됨')     |
| 오류           | `text-rose-600`, `border-rose-200`, `hover:bg-rose-50` | 에러 문구, 삭제 버튼         |

**글자색의 하한은 `text-slate-500`이다.** `text-slate-400`은 흰 배경에서 대비가
2.8:1밖에 되지 않아 작은 글자에 쓰면 WCAG AA(4.5:1)에 못 미친다. 날짜·원문 제목처럼
작고 흐린 글자도 `text-slate-500`(4.6:1)까지만 낮추고, `slate-400`은 **글자가 아닌
표시**에만 남긴다 — 지금 남아 있는 곳은 카드의 삭제 아이콘과 페이지네이션의
생략 기호(`…`, `aria-hidden`) 둘뿐이다.

**다크 모드는 지원하지 않는다.** `dark:` 변형을 쓰지 말 것 (전역에 다크 팔레트가
정의되어 있지 않아 일부만 반전된 화면이 된다).

### 2.2 카테고리 색 — 반드시 `category-colors.ts`를 거친다

카테고리는 7색(`slate` `violet` `blue` `emerald` `amber` `cyan` `rose`) 중 하나를
가진다. 색 클래스는 `src/lib/category-colors.ts`에 **전체 문자열로 나열**되어 있고,
UI는 두 헬퍼만 호출한다.

```tsx
import { badgeClass, dotClass } from "@/lib/category-colors";

<span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${badgeClass(category.color)}`}>
  {category.name}
</span>
<span className={`size-2 rounded-full ${dotClass(category.color)}`} />
```

> ⚠️ `bg-${color}-100` 같은 **동적 클래스 조립 금지.** Tailwind가 정적으로 추출하지
> 못해 빌드에서 클래스가 사라진다. 색을 추가하려면 `CATEGORY_COLORS`와 두 맵
> (`BADGE_CLASSES`, `DOT_CLASSES`)에 **모두** 넣어야 한다.

### 2.3 타이포그래피

본문 폰트는 Geist이며 한국어는 `"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR"`로
폴백된다(`globals.css`의 `@theme inline`). 폰트를 추가로 불러오지 않는다.

| 용도        | 클래스                                                                          |
| ----------- | ------------------------------------------------------------------------------- |
| 랜딩 타이틀 | `text-3xl font-bold tracking-tight`                                             |
| 페이지 제목 | `text-2xl font-bold tracking-tight`                                             |
| 카드 제목   | `text-lg font-semibold leading-snug tracking-tight text-balance text-slate-900` |
| 섹션 제목   | `text-sm font-semibold`                                                         |
| 본문        | `text-sm leading-relaxed`                                                       |
| 메타/보조   | `text-xs`                                                                       |

한국어는 줄바꿈이 촘촘해 보이므로 **여러 줄 문단에는 항상 `leading-relaxed`** 를 준다.

**한국어 줄바꿈은 `globals.css`의 `body`가 전역으로 처리한다** —
`word-break: keep-all`. 브라우저 기본값은 한글을 음절 단위로 끊어 '줄 / 인'처럼
낱말 가운데가 잘리는데, 이 화면은 전부 한국어라 예외가 없다. 그래서 문단마다
`break-keep`을 붙이지 않는다 — **JSX에 `break-keep`을 새로 쓰지 마라.**

전역 규칙이 건드리지 않는 두 가지는 유틸리티로 남아 있다:

- `break-words` — 어절을 붙여 두면 끊기지 않는 **긴 영문 토큰**이 좁은 카드를
  넘친다. 그런 값이 들어올 수 있는 곳(카드 제목·원문 제목)에만 준다.
- `text-balance`(제목처럼 2~3줄짜리 짧은 덩어리) / `text-pretty`(긴 문단) —
  끝줄에 한 단어만 남지 않게 한다.

### 2.4 모양 — 반지름 / 그림자 / 테두리

| 요소                  | 반지름         | 비고 |
| --------------------- | -------------- | ---- |
| 카드, 빈 상태 패널    | `rounded-xl`   |      |
| 폼 패널, 목록 행      | `rounded-lg`   |      |
| 버튼, 입력            | `rounded-md`   |      |
| 카테고리 칩, 배지, 점 | `rounded-full` |      |

그림자는 **카드에만** 쓴다: `shadow-sm` → `hover:shadow-md`(테두리도 함께
`hover:border-slate-300`으로 한 칸 진해진다 — §5).
버튼·칩·입력에는 그림자를 주지 않는다. 테두리는 항상 `border` 1px이며, 두꺼운
테두리나 `ring`은 배지(`ring-1`)와 포커스 표시에만 쓴다.

### 2.5 간격

- 페이지 좌우 여백: `px-6`, 상하: `py-10`
- 카드 내부 패딩: `p-5` / 폼·목록 행: `p-4`~`p-5`
- 카드 그리드 간격: `gap-5`
- 칩 사이: `gap-2`
- 카드 안 블록 사이는 **세 단계**로만 띄운다. 간격이 곧 묶음이므로 값을 섞지 마라:
  `mt-1`(짝 지어진 줄 — 제목과 원문 제목) < `mt-3`(문단 전환 — 요약) <
  `mt-4`(블록 전환 — 핵심 포인트). 하단 액션은 `mt-auto pt-6` + 구분선 아래 `pt-4`.

---

## 3. 레이아웃

```
<body class="min-h-full flex flex-col bg-slate-50 text-slate-900">
  └ <main class="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      ├ header        제목 + 설명 ─────── 뉴스 가져오기 · 계정
      ├ 검색 줄       [ 키워드 입력      ] [검색]            ← 공통
      ├ 카테고리 바   [전체][카테고리…][미분류]  [+ 카테고리]  ← /news만
      ├ 카드 그리드   grid gap-5 sm:grid-cols-2 lg:grid-cols-3
      └ 페이지네이션  [처음][이전] 1 2 [다음][끝]             ← /dashboard만
```

두 목록 화면의 차이는 **의도된 것**이다 — `/news`는 카테고리로 나눠 전체를 한 번에,
`/dashboard`는 9장씩 끊어 본다. 검색 줄만 양쪽에 공통으로 있다.

- 콘텐츠 폭: 대시보드 `max-w-6xl`, 관리/설정 화면 `max-w-4xl`, 로그인·랜딩은
  `max-w-md`로 가운데 정렬.
- `<main>`에 `flex-1`을 주어 짧은 페이지에서도 화면을 채운다.
- 브레이크포인트는 `sm`(640px)과 `lg`(1024px) 두 개만 쓴다. 카드 1열 → 2열 → 3열.

---

## 4. 컴포넌트

### 4.1 페이지 헤더

제목·설명은 왼쪽, 액션은 오른쪽. 좁은 화면에서 줄바꿈되도록 `flex-wrap`과
`items-start`를 쓴다.

```tsx
<header className="mb-6 flex flex-wrap items-start justify-between gap-4">
  <div>
    <h1 className="text-2xl font-bold tracking-tight">AI 뉴스</h1>
    <p className="mt-1 text-sm text-slate-500">
      TechCrunch · The Verge의 AI 뉴스를 Claude가 한국어로 정리합니다.
    </p>
  </div>
  <div className="flex items-start gap-4">{/* 주요 버튼, 계정 */}</div>
</header>
```

### 4.2 카테고리 바 — 카드 목록 **바로 위**

대시보드의 필터이자 현재 위치 표시다. 카드 그리드 바로 위에 `mb-6` 간격으로 둔다.
구성 순서는 고정이다.

```
[ 전체 24 ] [ ● 모델/연구 9 ] [ ● 제품/서비스 7 ] … [ 미분류 2 ]  [ + 카테고리 ]
```

1. **전체** — 항상 첫 번째, 필터 없음(`/news`)
2. **사용자 카테고리** — 저장 순서대로, 앞에 색 점(`dotClass`)과 뒤에 건수
3. **미분류** — 건수가 0보다 클 때만 표시 (`?category=uncategorized`)
4. **카테고리 추가 버튼** — 줄의 **맨 끝**

칩의 기본/선택 상태:

```tsx
function tabClass(selected: boolean) {
  return selected
    ? "border-slate-900 bg-slate-900 text-white"
    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400";
}

<nav className="flex flex-wrap items-center gap-2">
  <Link
    href="/news"
    className={`rounded-full border px-3.5 py-1.5 text-sm transition ${tabClass(active === undefined)}`}
  >
    전체 <span className="opacity-60">{counts.total}</span>
  </Link>
  {/* …카테고리 칩… */}
</nav>;
```

- 건수는 별도 색 대신 `opacity-60`으로 낮춘다 — 선택/비선택 양쪽에서 같은 규칙이 먹는다.
- 칩은 **링크**다(`<Link>`). 필터 상태는 URL 쿼리(`?category=`)로만 표현하고
  클라이언트 state로 들고 있지 않는다.
- 주소는 직접 조립하지 말고 `newsHref({ category, keyword })`로 만든다 — 탭을 옮겨도
  검색어(`?q=`)가 유지되어야 한다 (§4.10).
- 검색 중에는 건수도 **검색 범위 안에서** 센다. 탭 숫자의 합이 보이는 목록과 맞아야
  하므로, 검색 결과에 없는 카테고리는 `0`으로, 미분류는 아예 숨겨진다.
- 칩과 추가 버튼의 높이를 맞춰야 하므로 패딩은 `px-3.5 py-1.5`로 통일한다.

#### 카테고리 추가 버튼

마지막 칩 뒤에 붙으며, **점선 테두리**로 "항목이 아니라 액션"임을 구분한다.
`/categories`(카테고리 관리)로 이동한다.

```tsx
<Link
  href="/categories"
  aria-label="카테고리 추가"
  className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3.5 py-1.5 text-sm text-slate-500 transition hover:border-slate-400 hover:text-slate-900"
>
  <span aria-hidden className="text-base leading-none">
    +
  </span>
  카테고리
</Link>
```

- 다른 칩들과 시각적으로 경쟁하지 않도록 배경은 투명하게 둔다.
- 좁은 화면에서 줄이 넘어가면 자연스럽게 다음 줄 끝에 놓인다 — 별도 처리 불필요.

### 4.3 뉴스 카드

대시보드의 기본 단위. **제목이 주인공이고, 나머지는 제목을 고르게 돕는 보조 정보**다.
스무 장을 훑으며 '무엇을 읽을지' 고르는 화면이므로 칩·배지가 제목보다 먼저 읽히면
안 된다. 구조는 **높이를 서로 맞추고 액션을 바닥에 고정**한다
(`h-full` + `flex-col` + 액션 줄의 `mt-auto`).

```tsx
<article className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:border-slate-300 hover:shadow-md motion-reduce:transition-none">
```

`group`은 장식이 아니다 — 카드에 올렸을 때 **제목에 밑줄이 들어가고 삭제 버튼이
드러나게** 하는 연결고리다(§5).

내용 순서(바꾸지 말 것):

| #   | 영역                             | 스타일                                                                                                         |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | 메타 줄 — 카테고리 / 출처 / 날짜 | `mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs`                                                 |
| 2   | 한국어 제목 (원문 링크)          | `text-lg font-semibold leading-snug tracking-tight text-balance break-words`                                   |
| 3   | 원문 제목                        | `mt-1 line-clamp-2 text-xs leading-relaxed break-words text-slate-500`                                         |
| 4   | 한국어 요약                      | `mt-3 text-sm leading-relaxed text-pretty text-slate-700`                                                      |
| 5   | 핵심 포인트 (있을 때만)          | `mt-4 space-y-1.5`, 각 항목 `flex gap-2 text-sm leading-relaxed text-slate-600`                                |
| 6   | 액션 줄 — 원문 보기 / 뉴스 저장  | `mt-auto pt-6` > `-mx-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 pt-4` |
| 7   | 오류 문구 (있을 때만)            | `mt-2 text-xs leading-relaxed text-rose-600`                                                                   |

세부 규칙:

- **메타 줄에 칩을 쌓지 않는다.** 카테고리는 배지 대신 **색 점 + 글자**
  (`inline-flex items-center gap-1.5 font-medium text-slate-700` + `size-1.5 rounded-full ${dotClass(...)}`),
  출처는 `font-medium text-slate-600`, 날짜는 `text-slate-500`이다.
  카테고리가 없으면 **"미분류"** 문구와 기본 `slate` 점으로 떨어진다.
- 출처와 날짜는 붙여 두면 한 문장처럼 읽히므로 **세로 실선**(`h-3 w-px bg-slate-200`)으로
  끊고, 줄바꿈될 때 구분선만 다음 줄에 남지 않도록 **둘을 한 `span`으로 묶는다**
  (모바일 1열에서는 실제로 이 지점에서 접힌다).
- 줄에 남는 유일한 pill은 **'번역 대기'·'번역 실패'** 상태 배지다
  (`rounded-full px-2 py-0.5 font-medium ring-1` + `badgeClass("slate" | "rose")`).
  배지가 하나뿐이라 상태가 눈에 들어온다 — 여기에 다른 pill을 더하지 마라.
- 날짜: `Intl.DateTimeFormat("ko-KR", { month:"long", day:"numeric", hour:"2-digit", minute:"2-digit" })`,
  값이 없으면 `"날짜 미상"`.
- **제목 자체가 원문 링크**다(`<h2>` 안의 `<a>`). 카드 전체를 링크로 감싸지는 않는다 —
  안에 버튼이 있어 중첩 클릭이 된다. 포커스는
  `focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900`.
- 원문 제목(3)은 확인용이므로 `line-clamp-2`로 묶어 카드 높이를 먹지 않게 한다.
- 불릿은 `list-disc` 대신 `size-1 rounded-full bg-slate-400` 점을 `mt-2`로 띄워
  한국어 줄간격(`leading-relaxed`)의 첫 줄 중앙에 맞춘다.
- 읽는 영역과 누르는 영역은 **가는 선 하나**로 나눈다. 바깥 `div`가 `mt-auto pt-6`으로
  액션을 바닥에 붙이며 선 위 여백을 만들고, 안쪽 `div`가 `-mx-5`/`px-5`로 카드 패딩을
  가로질러 선을 카드 폭까지 늘린다. 카드 안에 선은 이 하나뿐이다.
- 외부 링크는 예외 없이 `target="_blank" rel="noreferrer noopener"`, 끝에 `↗`.
- 제목(2)·원문 제목(3)에는 `break-words`를 함께 준다. 모바일 1열에서 카드 폭이
  312px 정도까지 줄어드는데, 끊기지 않는 긴 영문 토큰이 들어오면 카드를 넘친다.
- 삭제(`×`)는 파괴적 동작이라 제목보다 먼저 눈에 들어오면 안 된다. 터치에서는 늘 보이고,
  데스크톱에서는 카드에 올리거나 카드 안으로 포커스가 들어올 때만 드러낸다:
  `sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100`
  (`opacity-0`은 포커스를 막지 않으므로 키보드로도 닿는다).

### 4.4 버튼

| 종류          | 클래스                                                                                                                               | 쓰는 곳                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| Primary       | `rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60`                 | 뉴스 가져오기, 폼 제출     |
| Secondary     | `rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60` | 뉴스 저장, 수정            |
| Danger        | `rounded-md border border-rose-200 px-3 py-1.5 text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-50`                           | 삭제                       |
| Quiet(텍스트) | `text-sm text-slate-500 hover:text-slate-900`                                                                                        | 취소, 뒤로 가기, 보조 이동 |

- 비활성은 `disabled` 속성 + `disabled:opacity-60`(또는 `-50`)으로만 표현한다.
  숨기거나 회색 배경으로 바꾸지 않는다.
- 로딩 중에는 라벨을 바꾼다: `뉴스 가져오기 → 가져오는 중…`, `뉴스 저장 → 저장 중…`
  (말줄임표는 `…` 한 글자).
- 저장이 끝난 버튼은 `저장됨`(성공색)으로 바뀌고 Notion 페이지 링크가 된다.
- 스피너가 필요하면 버튼 안에 `inline-flex items-center gap-2`로 넣는다:
  `size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white`.
- 파괴적 동작(삭제)은 실행 전에 `window.confirm`으로 결과를 한국어로 설명한다
  (예: 기사 N건이 '미분류'로 이동합니다).
- **모바일 탭 영역**은 `min-h-11`(44px) + `sm:min-h-0`으로 확보한다. `py-1.5`
  버튼은 ~32px, `text-xs` 링크는 ~16px으로 손가락에는 너무 작다. 데스크톱에서는
  원래 높이로 돌아가므로 표의 클래스는 그대로 두고 이 두 개만 덧붙인다.
  글자 위치가 밀리면 `inline-flex items-center`를, 정렬이 깨지면 음수 마진
  (`-mr-2 sm:mr-0`)을 함께 쓴다.

### 4.5 빈 상태

데이터가 없는 자리는 비워 두지 않고 점선 패널로 **다음 행동을 안내**한다.

```tsx
<div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
  <p className="text-sm text-slate-600">
    아직 수집된 뉴스가 없습니다. &apos;뉴스 가져오기&apos;를 눌러보세요.
  </p>
</div>
```

"수집된 기사가 아예 없음"과 "이 카테고리만 비어 있음"은 **다른 문구**를 쓴다.

### 4.6 폼

```tsx
<label className="block">
  <span className="mb-1 block text-xs font-medium text-slate-600">이름</span>
  <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900" />
</label>
```

- 라벨은 `<label>`로 입력을 감싸 암묵적으로 연결한다.
- 포커스는 `outline-none focus:border-slate-900` — 테두리 색 변화로만 표시한다.
- 라벨 뒤 보조 설명은 `font-normal text-slate-400`으로 톤을 낮춰 덧붙인다.
- 입력 제한은 `required` / `maxLength`로 브라우저에 맡기고, 서버 검증 결과는
  아래 상태 문구로 돌려준다.
- 색 선택처럼 라디오를 시각화할 때는 `peer sr-only` + `peer-checked:ring-2`를 쓴다
  (네이티브 라디오를 지우지 않으므로 키보드 접근이 유지된다).

### 4.7 상태·알림 문구

토스트나 모달 알림을 쓰지 않는다. **동작을 일으킨 컨트롤 바로 옆**에 작은 문구로 띄운다.

| 종류      | 클래스                                                                                     |
| --------- | ------------------------------------------------------------------------------------------ |
| 성공      | `text-sm text-emerald-600` (또는 `border-emerald-200 bg-emerald-50 text-emerald-700` 배지) |
| 실패      | `text-sm text-rose-600` / 카드 안에서는 `text-xs`                                          |
| 진행 안내 | `text-xs text-slate-500`                                                                   |

오류가 여러 건이면 목록을 펼침으로 접는다:

```tsx
<details>
  <summary className="cursor-pointer text-xs text-rose-600">
    오류 3건 보기
  </summary>
  <ul className="mt-1 space-y-1 text-xs text-rose-600">…</ul>
</details>
```

오래 걸리는 작업은 **예상 시간을 알려 준다** — "RSS를 읽고 Claude가 번역·요약하는
중입니다. 30초 정도 걸립니다."

### 4.8 로딩·에러 화면 (`loading.tsx` / `error.tsx`)

페이지가 서버에서 데이터를 기다리는 동안과 실패했을 때의 화면이다.
둘 다 **페이지의 헤더를 그대로 반복해** 같은 자리에 있다는 느낌을 유지한다
(`max-w-*` · `px-6 py-10` · `text-2xl font-bold tracking-tight`).

- **로딩**: 스켈레톤을 쓰지 않는다(§1 원칙 4). 헤더 아래에 진행 안내 한 줄
  (`text-xs text-slate-500`) — 예: "뉴스를 불러오는 중입니다…".
- **에러**: 빈 상태와 같은 패널 모양에 테두리만 오류색으로 바꾼다
  (`rounded-xl border border-rose-200 bg-white px-6 py-16 text-center`),
  문구는 `text-sm text-rose-600`, 복구 버튼은 Secondary로 둔다.
- 에러 화면에 **raw 에러 메시지를 넣지 않는다.** 한국어 고정 문구만 보여 주고
  원본은 `console.error`로 남긴다. 서버 로그와 맞춰야 할 때만 `error.digest`를
  `text-xs text-slate-400`으로 덧붙인다.

### 4.9 페이지네이션

카드 그리드 **아래 가운데**에 둔다 (`mt-8 flex flex-wrap items-center justify-center gap-2`).
한 페이지는 **9장** — `lg`의 3열 기준으로 꽉 찬 3줄이다.

```tsx
<nav aria-label="페이지 이동" className="mt-8 flex flex-wrap items-center justify-center gap-2">
```

구성은 **`[처음] [이전] 1 … 48 49 [50] 51 52 … 100 [다음] [끝]`** 이다.

| 요소              | 클래스                                                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 처음/이전/다음/끝 | Secondary 버튼과 같은 조합 + `inline-flex min-h-11 items-center sm:min-h-0`                                                                              |
| 페이지 번호       | 카테고리 칩과 같은 선택 규칙 — 현재 `border-slate-900 bg-slate-900 text-white`, 나머지 `border-slate-200 bg-white text-slate-600 hover:border-slate-400` |
| 생략 기호         | `px-1 text-sm text-slate-400` + `aria-hidden`                                                                                                            |

- 모두 `<Link>`다. 페이지 이동은 주소(`?page=`)로 표현하고 클라이언트 상태로 만들지
  않는다 — 새로고침·뒤로 가기·북마크가 그대로 동작해야 한다.
- 다른 필터는 **페이지를 넘겨도 유지된다.** `filter` 프롭으로 받아 모든 링크에 함께
  싣는다(`newsHref(basePath, { ...filter, page })`) — 2페이지로 갔더니 검색이 풀리면
  안 된다.
- **1페이지는 쿼리 없이** `/dashboard`로 간다. 같은 화면에 주소가 두 개 생기지 않게 한다.
- 이동 버튼은 비활성일 때도 **숨기지 않고** `opacity-60`으로 자리를 지킨다
  (§4.4). `<Link>`에는 `disabled`가 없으므로 `<span aria-disabled>`로 바꿔 렌더한다.
  1페이지에서는 `[처음]`·`[이전]`이, 마지막 페이지에서는 `[다음]`·`[끝]`이 비활성이다.
- 번호는 **첫 페이지·마지막 페이지·현재 기준 앞뒤 2개**(`SIBLING_COUNT`)만 남긴다.
  끊긴 자리에만 `…`를 넣고, 번호가 이어지면 그 자리의 `…`는 생략한다.

  | 상황          | 표시                                                |
  | ------------- | --------------------------------------------------- |
  | 100쪽 중 50쪽 | `1 … 48 49 **50** 51 52 … 100`                      |
  | 100쪽 중 4쪽  | `1 2 3 **4** 5 6 … 100` (앞이 이어져 `…` 없음)      |
  | 100쪽 중 97쪽 | `1 … 95 96 **97** 98 99 100` (뒤가 이어져 `…` 없음) |
  | 5쪽 중 3쪽    | `1 2 **3** 4 5` (전부 이어져 `…` 없음)              |

- 현재 페이지에 `aria-current="page"`를 준다. 번호만 있는 링크에는
  `aria-label="3페이지"`를 붙인다.
- 페이지가 하나뿐이면 **아무것도 렌더하지 않는다.**
- 범위를 벗어난 `?page=`는 빈 화면 대신 가장 가까운 페이지로 떨어뜨린다
  (없는 카테고리를 '전체'로 되돌리는 §4.2와 같은 태도).

### 4.10 키워드 검색 줄 — 헤더 바로 아래 (`/news` · `/dashboard` 공통)

검색은 카테고리보다 넓은 범위를 좁히므로 헤더와 카드 사이, **카테고리 바 위**에
둔다(`/news`는 `mb-4`, 카테고리 바가 없는 `/dashboard`는 `mb-6`).
§4.2를 "카드 목록 바로 위"로 유지하면서, 위에서 아래로 _검색 → 카테고리 → 카드_
순으로 범위가 좁아지게 읽힌다. 두 화면이 같은 `NewsSearch`를 쓰고 `basePath`만 다르다.

```tsx
<form role="search" onSubmit={…} className="flex w-full max-w-md gap-2">
  <input
    type="search"
    maxLength={SEARCH_KEYWORD_MAX_LENGTH}
    aria-label="키워드 검색"
    placeholder="제목·요약에서 키워드 검색"
    className="w-full flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
  />
  <button
    type="submit"
    className="min-h-11 shrink-0 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:min-h-0"
  >
    검색
  </button>
</form>
```

- 폭은 `max-w-md`. 카드 그리드 전체 폭을 쓰지 않는다 — 필터는 콘텐츠가 아니다.
- `<form>`으로 감싸 **Enter와 '검색' 버튼이 같은 경로**로 제출되게 한다.
  `onKeyDown`으로 Enter를 따로 잡지 말 것.
- 확정된 검색어는 주소(`?q=`)에만 두고, **입력 중인 글자만** 로컬 state다(§4.2와 같은 태도).
  제출은 `router.push(newsHref(...))`를 `startTransition`으로 감싼다.
- 버튼은 Primary(§4.4). 진행 중에는 라벨을 `검색 → 검색 중…`으로 바꾸고 `disabled`를 준다.
- 입력에 라벨 글자를 두지 않으므로 `aria-label="키워드 검색"`과 `role="search"`를 준다.
- 검색어가 적용된 동안 아래에 건수와 해제를 한 줄로 붙인다(§4.7 진행 안내):
  `mt-2 text-xs text-slate-500` — `'키워드' 검색 결과 N건  [검색 해제]`.
  해제는 밑줄 텍스트 버튼이고, 주소에서 `?q=`만 빼 카테고리는 유지한다.
- 검색 결과가 없을 때의 빈 상태는 **"이 카테고리에 뉴스가 없음"과 다른 문구**를 쓴다(§4.5):
  `'키워드'에 해당하는 뉴스가 없습니다.` + 검색 범위 안내 한 줄.
- 건수를 **두 번 말하지 않는다.** 페이지 헤더가 이미 건수를 말하는 `/dashboard`에서는
  `resultCount`를 주지 않아 상태 줄이 `'키워드'로 검색 중 [검색 해제]`로 줄어든다.
  대신 헤더가 주어를 바꿔 말한다 — `'키워드' 검색 결과 12건 중 2/2 페이지입니다.`
  ("수집한 AI 뉴스 N건"을 그대로 쓰면 기사가 줄어든 것처럼 읽힌다.)
- 페이지네이션이 있는 화면에서는 검색이 **항상 1페이지부터** 보여야 한다. 제출할 때
  `page`를 넘기지 않으면 `newsHref`가 알아서 빼므로 따로 처리할 것이 없다(§4.9).

---

## 5. 상호작용 규칙

- 호버가 있는 모든 요소에 `transition duration-200 motion-reduce:transition-none`을 붙인다
  (`prefers-reduced-motion`을 켠 사용자에게는 움직임 없이 결과만 바뀐다).
- 호버 효과는 **한 가지 뜻만** 전한다: 칩은 테두리, 버튼은 배경, 링크는 글자색.
  카드만 예외로 `shadow-md` + `border-slate-300` + **제목 밑줄**을 함께 바꾸는데,
  셋이 '이 카드가 눌리는 것이고 누르면 원문으로 간다'는 한 가지를 말하기 때문이다.
  그림자만 바뀌면 무엇을 누르는 카드인지 보이지 않는다.
- 숨겨 둔 컨트롤(카드의 삭제 `×`)은 `opacity`로만 감춘다. `hidden`·`display:none`은
  키보드 포커스를 막고, 호버가 없는 터치 기기에서는 영영 닿지 않는다 — 그래서
  `sm:` 이상에서만 감추고 `group-focus-within`으로 되살린다.
- 클릭 후 바뀌는 서버 데이터는 `router.refresh()`를 `startTransition`으로 감싸
  갱신한다(페이지 전체 리로드 금지).
- 낙관적 UI를 쓰지 않는다. 저장이 끝난 뒤에 상태를 바꾼다.

## 6. 접근성

- 장식용 요소(점, 스피너, `+` 기호)에는 `aria-hidden`을 준다.
- 아이콘만 있는 컨트롤에는 `aria-label`을 준다.
- 상태를 색으로만 구분하지 않는다 — 배지에는 텍스트가, 선택된 칩에는 대비가 함께 있다.
- 글자에 쓰는 가장 흐린 회색은 `text-slate-500`까지다(§2.1). `text-slate-400`은
  대비가 2.8:1이라 **글자가 아닌 표시**(불릿 점, 아이콘, `aria-hidden` 생략 기호)에만 쓴다.
- 카드 제목은 `<h2>`, 페이지 제목은 `<h1>` — 시각적 크기 때문에 레벨을 건너뛰지 않는다.

## 7. 하지 말 것

- `bg-${color}-100` 같은 동적 Tailwind 클래스 조립 (§2.2)
- `dark:` 변형, 임의 값(`text-[13px]`), 인라인 `style`
- 전역 CSS 규칙 추가 — `globals.css`는 폰트 변수와 `word-break`만 둔다.
  화면 하나에만 필요한 규칙은 예외 없이 유틸리티로 쓴다
- 문단에 `break-keep` 붙이기 — 전역으로 이미 걸려 있다 (§2.3)
- `slate` 외의 회색 계열(`gray`, `zinc`, `neutral`) 혼용
- 토스트·모달 알림, 카드 안의 카드, 2단계 이상의 그림자
- 영어 원문 에러 메시지 노출
