import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import * as schema from "./schema";

type Database = NeonHttpDatabase<typeof schema>;

let instance: Database | null = null;

function getDb(): Database {
  if (instance) return instance;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL 환경변수가 설정되지 않았습니다. .env.local을 확인하세요.",
    );
  }

  instance = drizzle(neon(url), { schema });
  return instance;
}

/**
 * 지연 초기화 프록시.
 * `next build`의 페이지 데이터 수집 단계는 모듈을 그냥 평가하므로, 이 시점에
 * DATABASE_URL을 요구하면 빌드가 깨진다. 실제 쿼리를 쓸 때 처음 연결한다.
 */
export const db: Database = new Proxy({} as Database, {
  get(_target, property) {
    const database = getDb();
    const value = Reflect.get(database, property) as unknown;
    return typeof value === "function" ? value.bind(database) : value;
  },
});

export { schema };
