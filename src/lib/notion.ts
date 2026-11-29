import { Client, APIResponseError } from "@notionhq/client";
import type {
  BlockObjectRequest,
  CreatePageParameters,
} from "@notionhq/client/build/src/api-endpoints";

import type { Article } from "@/db/schema";
import { SOURCE_LABELS } from "./rss";

/**
 * 기대하는 Notion 데이터베이스 속성 이름.
 * 제목(title) 속성은 이름이 무엇이든 자동으로 찾으므로 여기 없다.
 * 나머지는 이름이 맞지 않으면 조용히 건너뛴다 — 저장 자체는 성공시킨다.
 */
const PROPERTY_NAMES = {
  url: "원문 링크",
  category: "카테고리",
  source: "출처",
  publishedAt: "발행일",
  summary: "요약",
} as const;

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

/** 요청한 이름의 속성이 기대한 타입으로 존재할 때만 true */
function hasProperty(
  properties: Record<string, { type: string }>,
  name: string,
  type: string,
): boolean {
  return properties[name]?.type === type;
}

type PageProperties = NonNullable<CreatePageParameters["properties"]>;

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

  if (hasProperty(properties, PROPERTY_NAMES.url, "url")) {
    result[PROPERTY_NAMES.url] = { url: article.url };
  }

  if (
    categoryName &&
    hasProperty(properties, PROPERTY_NAMES.category, "select")
  ) {
    result[PROPERTY_NAMES.category] = { select: { name: categoryName } };
  }

  if (hasProperty(properties, PROPERTY_NAMES.source, "select")) {
    result[PROPERTY_NAMES.source] = {
      select: { name: SOURCE_LABELS[article.source] ?? article.source },
    };
  }

  if (
    article.publishedAt &&
    hasProperty(properties, PROPERTY_NAMES.publishedAt, "date")
  ) {
    result[PROPERTY_NAMES.publishedAt] = {
      date: { start: article.publishedAt.toISOString() },
    };
  }

  const summary = displaySummary(article);
  if (summary && hasProperty(properties, PROPERTY_NAMES.summary, "rich_text")) {
    result[PROPERTY_NAMES.summary] = {
      rich_text: [{ text: { content: truncate(summary) } }],
    };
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
