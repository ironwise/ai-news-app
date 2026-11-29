import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "  PASS" : "  FAIL"}  ${label}${detail ? " — " + detail : ""}`);
  ok ? pass++ : fail++;
};

// --- 0. db:push가 적용할 DDL을 그대로 실행 ---
// drizzle/의 .sql을 파일명 순서대로 전부 적용한다 — 스키마를 바꾸면 0001, 0002…가
// 더 쌓이므로 첫 파일만 읽으면 검증이 옛 스키마를 보게 된다.
const sqlFiles = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
for (const file of sqlFiles) {
  const ddl = readFileSync(`drizzle/${file}`, "utf8");
  for (const stmt of ddl.split("--> statement-breakpoint")) {
    if (stmt.trim()) await db.exec(stmt);
  }
}
console.log(`\n[0] DDL 적용 (drizzle/ — ${sqlFiles.join(", ")})`);
const tables = await db.query(
  `select table_name from information_schema.tables where table_schema='public' order by table_name`);
check("테이블 2개 생성", tables.rows.length === 2,
  tables.rows.map((r) => r.table_name).join(", "));

// --- 1. 사용자별 기본 카테고리 시드 ---
console.log("\n[1] 카테고리 시드 + 사용자별 분리");
const CATS = [
  ["모델/연구", "새 모델, 논문, 벤치마크", "violet", 0],
  ["제품·서비스", "제품 출시와 업데이트", "blue", 1],
  ["기업·투자", "투자, 인수합병, 실적", "emerald", 2],
];
for (const user of ["user_A", "user_B"]) {
  for (const [name, desc, color, order] of CATS) {
    await db.query(
      `insert into categories (user_id,name,description,color,sort_order) values ($1,$2,$3,$4,$5)`,
      [user, name, desc, color, order]);
  }
}
const catA = await db.query(`select id,name from categories where user_id='user_A' order by sort_order`);
check("user_A 카테고리 3개", catA.rows.length === 3);

// 같은 사용자가 같은 이름을 또 넣으면 유니크 위반
let uniqueBlocked = false;
try {
  await db.query(`insert into categories (user_id,name) values ('user_A','모델/연구')`);
} catch (e) { uniqueBlocked = e.message.includes("categories_user_name_unique") || e.code === "23505"; }
check("같은 사용자 내 카테고리 이름 중복 차단", uniqueBlocked);

// 다른 사용자는 같은 이름 허용
const bCount = await db.query(`select count(*)::int c from categories where user_id='user_B'`);
check("다른 사용자는 같은 이름 허용", bCount.rows[0].c === 3);

// --- 2. 기사 삽입 + 중복 방지 (on conflict) ---
console.log("\n[2] 중복 방지 — '뉴스 가져오기' 연속 2회");
const modelCatId = catA.rows[0].id;
const INSERT = `insert into articles
  (user_id,source,guid,url,original_title,title_ko,summary_ko,key_points,category_id,published_at)
  values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
  on conflict ("user_id","guid") do nothing returning id`;

const items = [
  ["techcrunch", "g1", "T1", "제목1", "2026-11-15T10:00:00Z", modelCatId],
  ["techcrunch", "g2", "T2", "제목2", "2026-11-14T10:00:00Z", modelCatId],
  ["theverge",   "g3", "T3", "제목3", null,                   null],
];
const insertAll = async (user) => {
  let created = 0;
  for (const [src, guid, orig, ko, pub, cat] of items) {
    const r = await db.query(INSERT,
      [user, src, guid, `https://x/${guid}`, orig, ko, "요약", JSON.stringify(["a","b"]), cat, pub]);
    created += r.rows.length;
  }
  return created;
};
check("1회차: 3건 생성", (await insertAll("user_A")) === 3);
check("2회차: 0건 생성 (전부 중복 스킵)", (await insertAll("user_A")) === 0);
check("다른 사용자는 같은 guid 수집 가능", (await insertAll("user_B")) === 3);

// --- 3. 정렬: published_at desc nulls last ---
console.log("\n[3] 목록 정렬 (desc nulls last)");
const listed = await db.query(
  `select "articles"."title_ko", "categories"."name" as cat from "articles"
   left join "categories" on "articles"."category_id" = "categories"."id"
   where "articles"."user_id" = $1
   order by "articles"."published_at" desc nulls last, "articles"."fetched_at" desc`, ["user_A"]);
const order = listed.rows.map((r) => r.title_ko);
check("날짜 최신순 + 날짜없음 마지막", JSON.stringify(order) === JSON.stringify(["제목1","제목2","제목3"]),
  order.join(" > "));
check("leftJoin으로 미분류 기사도 포함", listed.rows.some((r) => r.cat === null));

// --- 4. 카테고리별 집계 ---
console.log("\n[4] 카테고리별 집계");
const counts = await db.query(
  `select "category_id", count(*)::int from "articles" where "articles"."user_id"=$1 group by "articles"."category_id"`,
  ["user_A"]);
const uncat = counts.rows.find((r) => r.category_id === null);
check("분류 2건 / 미분류 1건",
  counts.rows.find((r) => r.category_id === modelCatId)?.count === 2 && uncat?.count === 1);

// --- 5. 카테고리 삭제 → 기사 보존 + 미분류로 이동 ---
console.log("\n[5] 카테고리 삭제 시 기사 보존 (ON DELETE SET NULL)");
const beforeTotal = (await db.query(`select count(*)::int c from articles where user_id='user_A'`)).rows[0].c;
await db.query(`delete from "categories" where "categories"."id"=$1 and "categories"."user_id"=$2 returning "name"`,
  [modelCatId, "user_A"]);
const afterTotal = (await db.query(`select count(*)::int c from articles where user_id='user_A'`)).rows[0].c;
const nowNull = (await db.query(`select count(*)::int c from articles where user_id='user_A' and category_id is null`)).rows[0].c;
check("기사가 삭제되지 않음", beforeTotal === afterTotal, `${beforeTotal} → ${afterTotal}건`);
check("해당 기사가 미분류로 이동", nowNull === 3, `미분류 ${nowNull}건`);

// 소유권 조건: 남의 카테고리는 못 지움
const otherCat = (await db.query(`select id from categories where user_id='user_B' limit 1`)).rows[0].id;
const del = await db.query(
  `delete from "categories" where "categories"."id"=$1 and "categories"."user_id"=$2 returning "name"`,
  [otherCat, "user_A"]);
check("다른 사용자의 카테고리 삭제 차단", del.rows.length === 0);

// --- 6. 번역 전 기사 저장 (RSS 전용 수집) ---
console.log("\n[6] RSS 전용 수집 — 번역·요약 없이 저장");
const RSS_INSERT = `insert into articles
  (user_id,source,guid,url,original_title,original_excerpt,author,published_at)
  values ($1,$2,$3,$4,$5,$6,$7,$8)
  on conflict ("user_id","guid") do nothing returning id, title_ko, summary_ko, key_points, category_id`;
const rss = await db.query(RSS_INSERT, [
  "user_C", "techcrunch", "g-rss", "https://x/g-rss",
  "Raw title", "발췌", "Jane Doe", "2026-11-23T01:00:00Z",
]);
check("title_ko 없이도 INSERT 성공", rss.rows.length === 1);
check("번역·요약은 null", rss.rows[0]?.title_ko === null && rss.rows[0]?.summary_ko === null);
check("key_points는 빈 배열 기본값", JSON.stringify(rss.rows[0]?.key_points) === "[]");
check("category_id는 null (미분류)", rss.rows[0]?.category_id === null);

// 같은 guid로 다시 수집해도 중복이 쌓이지 않는다
const again = await db.query(RSS_INSERT, [
  "user_C", "techcrunch", "g-rss", "https://x/g-rss",
  "Raw title", "발췌", "Jane Doe", "2026-11-23T01:00:00Z",
]);
check("재수집 시 0건 생성", again.rows.length === 0);

// 나중 Claude 단계가 집어갈 작업 큐 — title_ko is null
const pending = await db.query(
  `select count(*)::int c from articles where user_id=$1 and title_ko is null`, ["user_C"]);
check("번역 대기 행을 title_ko is null로 찾을 수 있음", pending.rows[0].c === 1);

console.log(`\n${"=".repeat(46)}\n결과: ${pass} PASS / ${fail} FAIL\n${"=".repeat(46)}`);
process.exit(fail > 0 ? 1 : 0);
