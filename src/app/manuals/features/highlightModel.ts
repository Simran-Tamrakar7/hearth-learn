/* Pure highlight types + helpers (no "use client") so server routes can import them too. */

export const HL_COLORS = {
  yellow: "#FEF08A",
  green: "#BBF7D0",
  pink: "#FBCFE8",
  blue: "#BFDBFE",
} as const;

export type HighlightColor = keyof typeof HL_COLORS;
export type HighlightField = "full" | "summary" | "activities" | "aiSummary";
export type HighlightTabType = "fullContent" | "summary" | "activities" | "aiSummary";

export type ChapterHighlight = {
  id: string;
  text: string;
  color: HighlightColor;
  field: HighlightField;
  chapterId: string;
  start?: number;
  reviewLater?: boolean;
  reviewAt?: string | null;
};

export type HighlightStore = Record<string, ChapterHighlight[]>;

export function isHighlightColor(value: string): value is HighlightColor {
  return value in HL_COLORS;
}

export function fieldToTabType(field: HighlightField): HighlightTabType {
  if (field === "summary") return "summary";
  if (field === "activities" || field === "aiSummary") return "activities";
  return "fullContent";
}

export function tabTypeToField(tab: string): HighlightField {
  if (tab === "summary") return "summary";
  if (tab === "activities" || tab === "aiSummary") return "activities";
  return "full";
}
