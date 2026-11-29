import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import type { Category } from "@/db/schema";

/** 어느 카테고리에도 해당하지 않을 때 Claude가 돌려주는 값 */
export const UNCATEGORIZED = "미분류";

const MODEL = "claude-opus-5";

const ArticleAnalysis = z.object({
  titleKo: z
    .string()
    .describe("기사 제목을 자연스러운 한국어로 옮긴 것. 20자 내외."),
  summaryKo: z
    .string()
    .describe("기사 내용을 한국어 2~3문장으로 요약한 것."),
  keyPoints: z
    .array(z.string())
    .describe("기사의 핵심 포인트. 한국어 한 줄짜리 항목 2~3개."),
  categoryName: z
    .string()
    .describe(
      `주어진 카테고리 목록의 이름 중 하나를 그대로 적거나, 해당하는 것이 없으면 "${UNCATEGORIZED}".`,
    ),
});

export type ArticleAnalysis = z.infer<typeof ArticleAnalysis>;

/**
 * 분석에 필요한 최소 정보. 피드에서 막 읽은 `FeedItem`도, DB에 저장된 기사 행도
 * 이 모양을 만족하므로 두 경로가 같은 함수를 쓴다.
 */
export type AnalyzableArticle = {
  source: string;
  title: string;
  excerpt: string | null;
};

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY 환경변수가 설정되지 않았습니다. .env.local을 확인하세요.",
    );
  }
  client ??= new Anthropic();
  return client;
}

function buildSystemPrompt(categories: Category[]): string {
  const categoryList = categories
    .map((c) =>
      c.description
        ? `- ${c.name}: ${c.description}`
        : `- ${c.name}`,
    )
    .join("\n");

  return `당신은 해외 AI 뉴스를 한국 독자에게 전달하는 뉴스 편집자입니다.
영어 기사 하나를 받아 한국어 제목, 요약, 핵심 포인트, 카테고리를 만듭니다.

번역·요약 규칙:
- 자연스러운 한국어로 쓰고, 영어를 직역한 듯한 문장은 피합니다.
- 회사명·제품명·모델명은 원문 표기를 유지합니다 (예: OpenAI, GPT-5, Nvidia).
- 기술 용어는 널리 쓰이는 한국어가 있으면 그것을 쓰고, 없으면 원어를 그대로 둡니다.
- 주어진 발췌에 없는 사실은 절대 추측해서 덧붙이지 않습니다. 발췌가 짧으면 짧게 요약합니다.
- 요약은 "~했다", "~로 보인다" 같은 평서문으로 끝맺습니다.

카테고리 분류 규칙:
- 아래 목록에 있는 카테고리 이름 중 하나를 **글자 그대로** 골라야 합니다.
- 목록에 없는 새 카테고리를 만들지 마십시오.
- 어느 카테고리에도 명확히 해당하지 않으면 "${UNCATEGORIZED}"라고 답하십시오.
- 여러 카테고리에 걸치는 기사라면 기사의 핵심 주제에 가장 가까운 하나만 고릅니다.

사용 가능한 카테고리:
${categoryList}
- ${UNCATEGORIZED}: 위 어느 것에도 해당하지 않는 기사`;
}

/**
 * 기사 한 건을 번역·요약·분류한다.
 * 번역/요약/분류를 한 번의 호출로 처리해 호출 수를 줄이고 요약과 분류의 맥락을 일치시킨다.
 */
export async function analyzeArticle(
  item: AnalyzableArticle,
  categories: Category[],
): Promise<ArticleAnalysis> {
  const response = await getClient().messages.parse({
    model: MODEL,
    max_tokens: 2000,
    output_config: {
      format: zodOutputFormat(ArticleAnalysis),
      // 번역·요약·분류는 단순 작업이라 낮은 effort로 충분하다.
      effort: "low",
    },
    system: [
      {
        type: "text",
        text: buildSystemPrompt(categories),
        // 같은 배치의 기사들이 동일한 프리픽스를 공유한다.
        // (카테고리 목록이 짧으면 최소 캐시 길이에 못 미쳐 캐시되지 않을 수 있다.)
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [
      {
        role: "user",
        content: [
          `출처: ${item.source}`,
          `제목: ${item.title}`,
          "",
          "본문 발췌:",
          item.excerpt || "(발췌 없음 — 제목만 참고하십시오.)",
        ].join("\n"),
      },
    ],
  });

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new Error(
      `구조화 출력 파싱에 실패했습니다 (stop_reason: ${response.stop_reason}).`,
    );
  }

  return {
    ...parsed,
    keyPoints: parsed.keyPoints.slice(0, 3),
  };
}

/**
 * Claude가 돌려준 카테고리 이름을 실제 카테고리 id로 바꾼다.
 * 목록에 없는 이름이 오면 조용히 null(미분류)로 떨어뜨린다 — LLM 출력을 그대로 신뢰하지 않는다.
 */
export function resolveCategoryId(
  categoryName: string,
  categories: Category[],
): string | null {
  const normalized = categoryName.trim().toLowerCase();
  if (!normalized || normalized === UNCATEGORIZED) return null;

  const match = categories.find(
    (c) => c.name.trim().toLowerCase() === normalized,
  );
  return match?.id ?? null;
}

/** 사용자에게 보여줄 에러 메시지로 변환한다. */
export function describeClaudeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) {
    return "Claude API 키가 올바르지 않습니다. ANTHROPIC_API_KEY를 확인하세요.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "Claude API 호출 한도에 걸렸습니다. 잠시 후 다시 시도하세요.";
  }
  if (error instanceof Anthropic.BadRequestError) {
    return `Claude API 요청이 거부되었습니다: ${error.message}`;
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "Claude API에 연결할 수 없습니다. 네트워크를 확인하세요.";
  }
  if (error instanceof Anthropic.APIError) {
    return `Claude API 오류 (${error.status ?? "unknown"}): ${error.message}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** 429/5xx/연결 오류는 재시도할 가치가 있다. */
export function isRetryableClaudeError(error: unknown): boolean {
  if (error instanceof Anthropic.RateLimitError) return true;
  if (error instanceof Anthropic.APIConnectionError) return true;
  if (error instanceof Anthropic.APIError) {
    return typeof error.status === "number" && error.status >= 500;
  }
  return false;
}
