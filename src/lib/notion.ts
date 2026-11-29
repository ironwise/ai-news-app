import { Client, APIResponseError } from "@notionhq/client";
import type {
  BlockObjectRequest,
  CreatePageParameters,
} from "@notionhq/client/build/src/api-endpoints";

import type { Article } from "@/db/schema";
import { SOURCE_LABELS } from "./rss";

/**
 * 기대하는 Notion 데이터베이스 속성 — 이름 후보와 받아줄 타입을 함께 적는다.
 * 제목(title) 속성은 이름이 무엇이든 자동으로 찾으므로 여기 없다.
 *
 * 같은 뜻의 속성을 사람마다 다른 이름(발행일/날짜)과 다른 타입(선택/텍스트)으로
 * 만들기 때문에, 후보 중 하나라도 맞으면 채우고 전부 어긋나면 조용히 건너뛴다
 * — 설정이 달라도 저장 자체는 성공시킨다 (PRD FR-6.7).
 * 앞에 적은 이름·타입이 우선이다.
 */
const PROPERTY_CANDIDATES = {
  url: { names: ["원문 링크", "링크", "URL"], types: ["url", "rich_text"] },
  category: {
    names: ["카테고리", "분류"],
    types: ["select", "multi_select", "rich_text"],
  },
  source: {
    names: ["출처", "매체"],
    types: ["select", "multi_select", "rich_text"],
  },
  publishedAt: { names: ["발행일", "날짜"], types: ["date", "rich_text"] },
  summary: { names: ["요약"], types: ["rich_text"] },
} as const satisfies Record<
  string,
  { names: readonly string[]; types: readonly string[] }
>;

const NOTION_TEXT_LIMIT = 2000;

let client: Client | null = null;

function getClient(): Client {
  if (!process.env.NOTION_TOKEN) {
    throw new Error(
      "NOTION_TOKEN 환경변수가 설정되지 않았습니다. .env.local을 확인하세요.",
    );
  }
  client ??= new Client({ auth: process.env.NOTION_TOKEN });
  return client;
}

type DataSourceInfo = {
  id: string;
  properties: Record<string, { type: string }>;
};

let cachedDataSource: DataSourceInfo | null = null;

/**
 * Notion API 2025-09-03부터 데이터베이스 안의 페이지는 '데이터 소스'에 생성된다.
 * 사용자가 넣은 NOTION_DATABASE_ID가 데이터베이스 id든 데이터 소스 id든 모두 받아준다.
 */
async function resolveDataSource(): Promise<DataSourceInfo> {
  if (cachedDataSource) return cachedDataSource;

  const id = process.env.NOTION_DATABASE_ID;
  if (!id) {
    throw new Error(
      "NOTION_DATABASE_ID 환경변수가 설정되지 않았습니다. .env.local을 확인하세요.",
    );
  }

  const notion = getClient();
  let dataSourceId = id;

  try {
    const database = await notion.databases.retrieve({ database_id: id });
    const dataSources =
      "data_sources" in database ? database.data_sources : [];

    if (dataSources.length === 0) {
      throw new Error(
        "해당 Notion 데이터베이스에서 데이터 소스를 찾을 수 없습니다.",
      );
    }
    dataSourceId = dataSources[0].id;
  } catch (error) {
    // 넣은 값이 데이터 소스 id였다면 databases.retrieve가 404를 낸다 → 그대로 써본다.
    if (!(error instanceof APIResponseError) || error.status !== 404) {
      throw error;
    }
  }

  const dataSource = await notion.dataSources.retrieve({
    data_source_id: dataSourceId,
  });

  cachedDataSource = {
    id: dataSource.id,
    properties: ("properties" in dataSource
      ? dataSource.properties
      : {}) as Record<string, { type: string }>,
  };
  return cachedDataSource;
}

function truncate(text: string): string {
  return text.length > NOTION_TEXT_LIMIT
    ? `${text.slice(0, NOTION_TEXT_LIMIT - 1)}…`
    : text;
}

/**
 * 번역·요약은 수집 이후 단계에서 채워지므로, 그 전에 저장해도 깨지지 않게
 * 원문으로 떨어뜨린다. 제목은 반드시 있고, 요약은 발췌도 없으면 생략한다.
 */
function displayTitle(article: Article): string {
  return article.titleKo ?? article.originalTitle;
}

function displaySummary(article: Article): string | null {
  return article.summaryKo ?? article.originalExcerpt;
}

type MatchedProperty = { key: string; type: string };

/** 후보 이름을 앞에서부터 보며, 받아줄 타입으로 존재하는 첫 속성을 돌려준다. */
function findProperty(
  properties: Record<string, { type: string }>,
  candidate: { names: readonly string[]; types: readonly string[] },
): MatchedProperty | null {
  for (const name of candidate.names) {
    const type = properties[name]?.type;
    if (type && (candidate.types as readonly string[]).includes(type)) {
      return { key: name, type };
    }
  }
  return null;
}

type PageProperties = NonNullable<CreatePageParameters["properties"]>;
type PropertyValue = PageProperties[string];

function richText(text: string): PropertyValue {
  return { rich_text: [{ text: { content: truncate(text) } }] };
}

/** 선택·다중 선택·텍스트 중 실제 타입에 맞는 값으로 만든다. */
function nameValue(type: string, name: string): PropertyValue | null {
  switch (type) {
    case "select":
      return { select: { name } };
    case "multi_select":
      return { multi_select: [{ name }] };
    case "rich_text":
      return richText(name);
    default:
      return null;
  }
}

function buildProperties(
  article: Article,
  categoryName: string | null,
  properties: Record<string, { type: string }>,
): PageProperties {
  // 모든 Notion 데이터 소스에는 title 속성이 정확히 하나 있다 — 이름은 상관없이 찾는다.
  const titleKey = Object.keys(properties).find(
    (key) => properties[key].type === "title",
  );

  const result: PageProperties = {};

  if (titleKey) {
    result[titleKey] = {
      title: [{ text: { content: truncate(displayTitle(article)) } }],
    };
  }

  const urlProperty = findProperty(properties, PROPERTY_CANDIDATES.url);
  if (urlProperty) {
    result[urlProperty.key] =
      urlProperty.type === "url" ? { url: article.url } : richText(article.url);
  }

  const categoryProperty = findProperty(
    properties,
    PROPERTY_CANDIDATES.category,
  );
  if (categoryName && categoryProperty) {
    const value = nameValue(categoryProperty.type, categoryName);
    if (value) result[categoryProperty.key] = value;
  }

  const sourceProperty = findProperty(properties, PROPERTY_CANDIDATES.source);
  if (sourceProperty) {
    const value = nameValue(
      sourceProperty.type,
      SOURCE_LABELS[article.source] ?? article.source,
    );
    if (value) result[sourceProperty.key] = value;
  }

  const dateProperty = findProperty(
    properties,
    PROPERTY_CANDIDATES.publishedAt,
  );
  if (article.publishedAt && dateProperty) {
    const iso = article.publishedAt.toISOString();
    result[dateProperty.key] =
      dateProperty.type === "date"
        ? { date: { start: iso } }
        : // 텍스트 속성에는 ISO 날짜(YYYY-MM-DD)만 넣는다 — 정렬이 되는 표기다.
          richText(iso.slice(0, 10));
  }

  const summary = displaySummary(article);
  const summaryProperty = findProperty(properties, PROPERTY_CANDIDATES.summary);
  if (summary && summaryProperty) {
    result[summaryProperty.key] = richText(summary);
  }

  return result;
}

function buildBlocks(article: Article): BlockObjectRequest[] {
  const blocks: BlockObjectRequest[] = [];

  const summary = displaySummary(article);
  if (summary) {
    blocks.push({
      object: "block",
      type: "paragraph",
      paragraph: {
        rich_text: [{ type: "text", text: { content: truncate(summary) } }],
      },
    });
  }

  if (article.keyPoints.length > 0) {
    blocks.push({
      object: "block",
      type: "heading_3",
      heading_3: {
        rich_text: [{ type: "text", text: { content: "핵심 포인트" } }],
      },
    });

    for (const point of article.keyPoints) {
      blocks.push({
        object: "block",
        type: "bulleted_list_item",
        bulleted_list_item: {
          rich_text: [{ type: "text", text: { content: truncate(point) } }],
        },
      });
    }
  }

  blocks.push({
    object: "block",
    type: "paragraph",
    paragraph: {
      rich_text: [
        {
          type: "text",
          text: {
            content: `원문: ${article.originalTitle}`,
            link: { url: article.url },
          },
        },
      ],
    },
  });

  return blocks;
}

export type NotionSaveResult = { pageId: string; url: string | null };

export async function saveArticleToNotion(
  article: Article,
  categoryName: string | null,
): Promise<NotionSaveResult> {
  const dataSource = await resolveDataSource();

  const page = await getClient().pages.create({
    parent: { type: "data_source_id", data_source_id: dataSource.id },
    properties: buildProperties(article, categoryName, dataSource.properties),
    children: buildBlocks(article),
  });

  return {
    pageId: page.id,
    url: "url" in page ? page.url : null,
  };
}

/** 사용자에게 보여줄 에러 메시지로 변환한다. */
export function describeNotionError(error: unknown): string {
  if (error instanceof APIResponseError) {
    switch (error.code) {
      case "unauthorized":
        return "Notion 토큰이 올바르지 않습니다. NOTION_TOKEN을 확인하세요.";
      case "object_not_found":
        return "Notion 데이터베이스를 찾을 수 없습니다. ID가 맞는지, 그리고 데이터베이스 우측 상단 '...' → '연결'에서 통합을 추가했는지 확인하세요.";
      case "validation_error":
        return `Notion이 요청을 거부했습니다 (속성 이름이나 타입이 맞지 않을 수 있습니다): ${error.message}`;
      case "rate_limited":
        return "Notion API 호출 한도에 걸렸습니다. 잠시 후 다시 시도하세요.";
      default:
        return `Notion 오류 (${error.code}): ${error.message}`;
    }
  }
  return error instanceof Error ? error.message : String(error);
}
