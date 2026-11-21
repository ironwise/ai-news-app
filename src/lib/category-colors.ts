export const CATEGORY_COLORS = [
  "slate",
  "violet",
  "blue",
  "emerald",
  "amber",
  "cyan",
  "rose",
] as const;

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export function isCategoryColor(value: string): value is CategoryColor {
  return (CATEGORY_COLORS as readonly string[]).includes(value);
}

/** Tailwind가 클래스를 정적으로 추출할 수 있도록 전체 클래스 문자열을 나열한다. */
const BADGE_CLASSES: Record<CategoryColor, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  violet: "bg-violet-100 text-violet-700 ring-violet-200",
  blue: "bg-blue-100 text-blue-700 ring-blue-200",
  emerald: "bg-emerald-100 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-100 text-amber-800 ring-amber-200",
  cyan: "bg-cyan-100 text-cyan-700 ring-cyan-200",
  rose: "bg-rose-100 text-rose-700 ring-rose-200",
};

const DOT_CLASSES: Record<CategoryColor, string> = {
  slate: "bg-slate-400",
  violet: "bg-violet-500",
  blue: "bg-blue-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  cyan: "bg-cyan-500",
  rose: "bg-rose-500",
};

export function badgeClass(color: string | null | undefined): string {
  return BADGE_CLASSES[
    color && isCategoryColor(color) ? color : "slate"
  ];
}

export function dotClass(color: string | null | undefined): string {
  return DOT_CLASSES[color && isCategoryColor(color) ? color : "slate"];
}
