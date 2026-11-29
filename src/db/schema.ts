import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * 카테고리 — 사용자별로 분리된다.
 * `description`은 Claude 분류 프롬프트에 그대로 전달되므로 분류 정확도를 좌우한다.
 */
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    color: text("color").notNull().default("slate"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("categories_user_name_unique").on(t.userId, t.name),
    index("categories_user_sort_idx").on(t.userId, t.sortOrder),
  ],
);

/**
 * 수집된 기사 — 원문과 한국어 번역/요약을 함께 보관한다.
 * (userId, guid) 유니크 제약이 재수집 시 중복을 막는다.
 */
export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    source: text("source").notNull(),
    guid: text("guid").notNull(),
    url: text("url").notNull(),
    originalTitle: text("original_title").notNull(),
    originalExcerpt: text("original_excerpt"),
    // 피드가 작성자를 주지 않는 경우가 흔하므로 nullable이다.
    author: text("author"),
    // 번역·요약은 수집 이후의 별도 단계(Claude)에서 채운다 — 수집 직후에는 null이다.
    titleKo: text("title_ko"),
    summaryKo: text("summary_ko"),
    keyPoints: jsonb("key_points").$type<string[]>().notNull().default([]),
    // 가공 단계가 몇 번 시도했는지. 발췌가 깨진 기사를 영원히 재시도하지 않기 위한
    // 상한이고, 마지막 실패 이유는 카드에 한국어로 보여 준다.
    analysisAttempts: integer("analysis_attempts").notNull().default(0),
    analysisError: text("analysis_error"),
    // 카테고리를 삭제해도 기사는 남고 '미분류'가 된다.
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    notionPageId: text("notion_page_id"),
    notionPageUrl: text("notion_page_url"),
    notionSavedAt: timestamp("notion_saved_at", { withTimezone: true }),
  },
  (t) => [
    unique("articles_user_guid_unique").on(t.userId, t.guid),
    index("articles_user_published_idx").on(t.userId, t.publishedAt),
    index("articles_user_category_idx").on(t.userId, t.categoryId),
  ],
);

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
