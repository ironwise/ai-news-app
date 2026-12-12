import Parser from "rss-parser";

export type FeedSource = {
  /** DB의 articles.source에 저장되는 식별자 */
  key: string;
  label: string;
  url: string;
};

export const FEED_SOURCES: readonly FeedSource[] = [
  {
    key: "techcrunch",
    label: "TechCrunch",
    url: "https://techcrunch.com/category/artificial-intelligence/feed/",
  },
  {
    key: "theverge",
    label: "The Verge",
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
  },
];

export const SOURCE_LABELS: Record<string, string> = Object.fromEntries(
  FEED_SOURCES.map((s) => [s.key, s.label]),
);

/**
 * 피드당 가져올 최대 기사 수.
 * 1차 필터는 수집 기간(24시간)이고 이 값은 피드가 비정상적으로 길 때를 위한
 * 안전장치다 — 기간 안의 기사가 잘리지 않도록 넉넉하게 둔다.
 */
export const ITEMS_PER_FEED = 30;

/** 수집 대상 기간 — '지금으로부터 24시간'(달력상의 어제가 아닌 롤링 윈도우) */
export const COLLECT_WINDOW_HOURS = 24;

/** 수집 기간의 시작 시각. 라우트가 정책으로 넘겨 쓴다. */
export function collectWindowStart(hours = COLLECT_WINDOW_HOURS): Date {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

/** Claude에 넘길 발췌 최대 길이 */
const MAX_EXCERPT_CHARS = 1500;

/** 작성자 이름 최대 길이 — 일부 피드가 바이라인에 소속까지 넣는다. */
const MAX_AUTHOR_CHARS = 200;

const FETCH_TIMEOUT_MS = 15_000;

export type FeedItem = {
  source: string;
  guid: string;
  url: string;
  title: string;
  excerpt: string;
  author: string | null;
  publishedAt: Date | null;
};

// rss-parser는 Atom의 <entry>도 items로 정규화해주지만, 본문 필드 이름이
// 피드마다 달라서(description / content:encoded / content / summary) 전부 받아둔다.
type RawItem = {
  title?: string;
  link?: string;
  guid?: string;
  id?: string;
  isoDate?: string;
  pubDate?: string;
  content?: string;
  contentSnippet?: string;
  summary?: string;
  "content:encoded"?: string;
  // 작성자 필드도 피드마다 다르다. RSS는 dc:creator(=creator),
  // Atom은 <author><name>을 rss-parser가 객체로 넘겨줄 수 있다.
  creator?: string;
  author?: string | { name?: string };
};

const parser: Parser<unknown, RawItem> = new Parser({
  customFields: {
    item: ["id", "summary", "content:encoded"],
  },
});

/** HTML 태그와 엔티티를 제거해 평문 발췌를 만든다. */
export function toPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/\s+/g, " ")
    .trim();
}

function pickExcerpt(item: RawItem): string {
  // 긴 본문을 우선하되, 전문이 없으면 발췌라도 쓴다.
  const candidates = [
    item["content:encoded"],
    item.content,
    item.summary,
    item.contentSnippet,
  ];

  let best = "";
  for (const candidate of candidates) {
    if (!candidate) continue;
    const text = toPlainText(candidate);
    if (text.length > best.length) {
      best = text;
    }
  }

  return best.slice(0, MAX_EXCERPT_CHARS);
}

/** 피드마다 다른 작성자 필드를 하나로 정규화한다. 없으면 null. */
function pickAuthor(item: RawItem): string | null {
  const raw =
    item.creator ??
    (typeof item.author === "string" ? item.author : item.author?.name);

  const author = raw?.trim();
  return author ? author.slice(0, MAX_AUTHOR_CHARS) : null;
}

function parseDate(item: RawItem): Date | null {
  const raw = item.isoDate ?? item.pubDate;
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * 수집 기간 안의 기사인지 판단한다.
 * 발행일이 없는 기사는 '지난 24시간'임을 확인할 수 없으므로 제외한다
 * (두 피드 모두 발행일을 항상 준다 — 제외 건수는 호출자에게 알린다).
 */
function isWithinWindow(publishedAt: Date | null, since: Date): boolean {
  return publishedAt !== null && publishedAt.getTime() >= since.getTime();
}

type FeedFetch = {
  items: FeedItem[];
  /** 수집 기간을 벗어나(또는 발행일이 없어) 제외한 기사 수 */
  outOfWindow: number;
};

async function fetchFeed(source: FeedSource, since: Date): Promise<FeedFetch> {
  const response = await fetch(source.url, {
    headers: {
      // 기본 UA는 일부 매체에서 차단되므로 일반 브라우저처럼 보이게 한다.
      "User-Agent":
        "Mozilla/5.0 (compatible; ai-news-collector/1.0; +https://github.com)",
      Accept:
        "application/rss+xml, application/atom+xml, application/xml, text/xml",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `${source.label} 피드 요청 실패: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const xml = await response.text();
  const feed = await parser.parseString(xml);

  const parsed = (feed.items ?? [])
    .map((item): FeedItem | null => {
      const url = item.link?.trim();
      const title = item.title?.trim();
      if (!url || !title) return null;

      return {
        source: source.key,
        // guid > id > link 순. 피드 재발행 시에도 안정적인 값을 쓴다.
        guid: (item.guid ?? item.id ?? url).trim(),
        url,
        title,
        excerpt: pickExcerpt(item),
        author: pickAuthor(item),
        publishedAt: parseDate(item),
      };
    })
    .filter((item): item is FeedItem => item !== null);

  const recent = parsed.filter((item) =>
    isWithinWindow(item.publishedAt, since),
  );

  return {
    items: recent.slice(0, ITEMS_PER_FEED),
    outOfWindow: parsed.length - recent.length,
  };
}

export type FeedFetchResult = {
  items: FeedItem[];
  /** 수집 기간을 벗어나 제외한 기사 수 — "새 기사가 0건"인 이유를 설명한다 */
  outOfWindow: number;
  /** 가져오지 못한 피드의 사람이 읽을 수 있는 에러 메시지 */
  errors: string[];
};

/**
 * 모든 피드를 병렬로 가져온다.
 * 한 피드가 실패해도 나머지는 그대로 진행한다.
 *
 * @param since 이 시각 이후에 발행된 기사만 가져온다. 기본값은 24시간 전.
 */
export async function fetchAllFeeds(
  since: Date = collectWindowStart(),
): Promise<FeedFetchResult> {
  const results = await Promise.allSettled(
    FEED_SOURCES.map((source) => fetchFeed(source, since)),
  );

  const items: FeedItem[] = [];
  const errors: string[] = [];
  let outOfWindow = 0;

  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      items.push(...result.value.items);
      outOfWindow += result.value.outOfWindow;
    } else {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
      errors.push(`${FEED_SOURCES[index].label}: ${reason}`);
    }
  });

  // 같은 기사가 두 피드에 동시에 있을 가능성에 대비해 guid 기준으로 한 번 더 정리
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    if (seen.has(item.guid)) return false;
    seen.add(item.guid);
    return true;
  });

  return { items: unique, outOfWindow, errors };
}
