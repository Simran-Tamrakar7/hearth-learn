import type { CatalogStatus } from "../_catalog";
import testingMeta from "./types/testing-types/meta.json";
import playwrightMeta from "./types/playwright/meta.json";
import cypressMeta from "./types/cypress/meta.json";
import hearthManualMeta from "./types/hearth-manual/meta.json";
import jmeterMeta from "./types/jmeter/meta.json";
import sqlQaMeta from "./types/sql-qa/meta.json";
import { chapters as testingTypeChapters, chapterPaths as testingTypePaths } from "./types/testing-types/chapters-manifest";
import { chapters as playwrightChapters, chapterPaths as playwrightPaths } from "./types/playwright/chapters-manifest";
import { chapters as cypressChapters, chapterPaths as cypressPaths } from "./types/cypress/chapters-manifest";
import { chapters as hearthManualChapters, chapterPaths as hearthManualPaths } from "./types/hearth-manual/chapters-manifest";
import { chapters as jmeterChapters, chapterPaths as jmeterPaths } from "./types/jmeter/chapters-manifest";
import { chapters as sqlQaChapters, chapterPaths as sqlQaPaths } from "./types/sql-qa/chapters-manifest";
import type { ChapterRecord } from "./types";

/** Builtin manuals kept in the catalog (all others removed). */
import { BUILTIN_MANUAL_SLUGS } from "../../lib/manualAccess";
/** Built-in (official, shared) manual slugs — defined in src/lib/manualAccess.ts so the API can use them without loading chapters. */
export const KEPT_BUILTIN_SLUGS = BUILTIN_MANUAL_SLUGS;
export const KEPT_MANUAL_SLUGS = KEPT_BUILTIN_SLUGS;

export function isKeptBuiltinSlug(slug: string) {
  return (KEPT_BUILTIN_SLUGS as readonly string[]).includes(slug);
}

/** Path helpers for GitHub Pages / Next basePath. */
export const asset = (path: string) => {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");
  return `${base}/${String(path).replace(/^\//, "")}`;
};

export const genres = [
  { id: "all", label: "All", blurb: "Every path in the library.", color: "#0B3D2E" },
  { id: "automation", label: "Automation", blurb: "QA, E2E, APIs, pipelines.", color: "#0F766E" },
  { id: "quality", label: "Quality Craft", blurb: "Testing craft, a11y, perf, security.", color: "#0369A1" },
  { id: "delivery", label: "Delivery", blurb: "Agile, PM, product, work tracking.", color: "#C2410C" },
  { id: "design", label: "Design", blurb: "Visual craft, Figma, product UI.", color: "#B45309" },
  { id: "ai", label: "AI & Prompts", blurb: "Talk to models like a pro.", color: "#0D9488" },
  { id: "foundations", label: "Foundations", blurb: "Languages, Git, data.", color: "#A16207" },
  { id: "ops", label: "Ops & Systems", blurb: "CLI, cloud, observability, docs.", color: "#1D4ED8" },
  { id: "career", label: "Career", blurb: "Resume, portfolio, job hunt.", color: "#BE123C" },
  { id: "soft-skills", label: "Soft Skills", blurb: "Communicate, lead, collaborate.", color: "#15803D" },
];

/** Display category labels for catalog genre ids — single source (manuals/page.tsx). */
export const genreCategoryLabels: Record<string, string> = {
  all: "All",
  automation: "Automation & Testing",
  quality: "Quality Craft",
  delivery: "Delivery & Process",
  design: "Design",
  ai: "AI & Prompting",
  foundations: "Foundations",
  ops: "Ops & Systems",
  career: "Career",
  "soft-skills": "Soft Skills",
};

export function genreCategoryLabel(id: string) {
  return genreCategoryLabels[id] || "Foundations";
}

/** Normalize a lesson-step resource pill. */
export function stepResource(label: string, url: string, kind = "Docs") {
  return { label, url, kind };
}

/** Split long-form body text into readable paragraphs. */
export function bodyParagraphs(body: string) {
  if (!body) return [];
  return String(body)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, " ").trim())
    .filter(Boolean);
}

/** Build a book-style chapter from a compact definition. */
export function ch(def: Record<string, unknown>) {
  return {
    ...def,
    id: def.id,
    level: def.level,
    title: def.title,
    minutes: def.minutes ?? 20,
    durationLabel: def.durationLabel ?? null,
    phase: def.phase ?? null,
    kind: def.kind ?? "chapter",
    parentId: def.parentId ?? null,
    overview: def.overview,
    overviewText: def.overviewText ?? def.overview,
    why: def.why ?? null,
    when: def.when ?? null,
    practical: def.practical ?? null,
    tools: def.tools ?? [],
    learn: def.learn ?? [],
    steps: (Array.isArray(def.steps) ? def.steps : []).map((s, i) => normalizeStep(s, i)),
    checklist: def.checklist ?? [],
    practice: def.practice ?? null,
    links: def.links ?? [],
    citations: def.citations ?? [],
    resources: def.resources ?? [],
    note: def.note ?? null,
    partIntro: def.partIntro ?? null,
  };
}

/** Normalize one lesson step to the shared schema (string or object). */
export function normalizeStep(s: unknown, i: number) {
  if (typeof s === "string") {
    return {
      title: `Step ${i + 1}`,
      body: s,
      learnMore: null,
      image: null,
      resources: [],
      quiz: null,
      tryIt: null,
      doThis: null,
      tip: null,
      code: null,
      codeTitle: null,
      items: null,
      callout: null,
      aside: null,
    };
  }
  const step = s as Record<string, unknown>;
  const image = step.image as { src?: string; alt?: string; stickies?: unknown[] } | string | undefined;
  const callout = step.callout as { label?: string; body?: string; tone?: string } | string | undefined;
  const quiz = step.quiz as { question?: string; options?: string[]; answer?: number; explain?: string } | undefined;
  const tryIt = step.tryIt as { prompt?: string; code?: string; result?: string } | undefined;
  return {
    title: step.title ?? `Step ${i + 1}`,
    body: step.body ?? "",
    learnMore: step.learnMore ?? null,
    image: image
      ? {
          src: typeof image === "object" ? image.src ?? image : image,
          alt: typeof image === "object" ? image.alt ?? step.title ?? `Step ${i + 1}` : String(step.title ?? `Step ${i + 1}`),
          stickies: typeof image === "object" && Array.isArray(image.stickies) ? image.stickies : null,
        }
      : null,
    resources: (Array.isArray(step.resources) ? step.resources : []).map((r) => {
      const res = r as { label?: string; name?: string; url?: string; kind?: string; type?: string };
      return typeof r === "string"
        ? { label: "Link", url: r, kind: "Link" }
        : { label: res.label ?? res.name ?? "Link", url: res.url, kind: res.kind ?? res.type ?? "Docs" };
    }),
    quiz: quiz
      ? {
          question: quiz.question,
          options: quiz.options ?? [],
          answer: quiz.answer ?? 0,
          explain: quiz.explain ?? null,
        }
      : null,
    tryIt: tryIt
      ? {
          prompt: tryIt.prompt ?? "Try it",
          code: tryIt.code ?? "",
          result: tryIt.result ?? "",
        }
      : null,
    doThis: step.doThis ?? null,
    tip: step.tip ?? null,
    code: step.code ?? null,
    codeTitle: step.codeTitle ?? null,
    items: step.items ?? null,
    callout: callout
      ? {
          label: typeof callout === "object" ? callout.label ?? "Note" : "Note",
          body: typeof callout === "object" ? callout.body ?? "" : String(callout),
          tone: typeof callout === "object" ? callout.tone ?? "note" : "note",
        }
      : null,
    aside: step.aside ?? null,
  };
}

export function buildRoadmap(chapters: Record<string, unknown>[]) {
  return chapters.map((c, i) => ({
    id: c.id,
    n: c.displayNum ?? i + 1,
    title: c.title,
    level: c.level,
    minutes: c.minutes,
    phase: c.phase,
    kind: c.kind,
    parentId: c.parentId ?? null,
    durationLabel: c.durationLabel,
  }));
}

export function r(type: string, name: string, url: string, lang = "EN", free = true) {
  return { type, name, url, lang, free };
}

const LEADING_NUM = /^(?:§\s*)?\d+(?:\.\d+)*[.)]\s+/u;
const LEADING_CHAPTER_NO = /^(?:§\s*)?(\d+(?:\.\d+)*|[A-D])[.)]?\s+(.*)$/u;

export function titleHasLeadingNumber(title: string) {
  return LEADING_NUM.test(String(title || ""));
}

export function parseLeadingChapterNo(title: string): { num: string; rest: string } | null {
  const t = String(title || "").trim();
  const m = t.match(LEADING_CHAPTER_NO);
  if (!m?.[2]?.trim()) return null;
  return { num: m[1], rest: m[2].trim() };
}

export function stripLeadingNumber(title: string) {
  return String(title || "")
    .replace(LEADING_NUM, "")
    .trim();
}

export function chapterHeading(n: number, title: string) {
  const t = String(title || "").trim();
  if (titleHasLeadingNumber(t)) return t;
  return `${n}. ${t}`;
}

export function chapterNumber(n: number, title: string) {
  const m = String(title || "").match(/^(?:§\s*)?(\d+)(?:\.\d+)*[.)]\s+/u);
  if (m) return Number(m[1]);
  return n;
}

export function stepLabel(chapterNum: number, stepIndex: number, title: string) {
  return {
    num: `${chapterNum}.${stepIndex + 1}`,
    title: stripLeadingNumber(title) || String(title || "").trim(),
  };
}

export function assertManualNumberingOk() {
  if (chapterHeading(1, "1. Introduction") !== "1. Introduction") {
    throw new Error("should not double-prefix numbered titles");
  }
  if (chapterHeading(3, "Setup") !== "3. Setup") throw new Error("plain titles need prefix");
  if (chapterNumber(6, "5. Locators") !== 5) throw new Error("parse title number");
  if (stepLabel(5, 0, "History").num !== "5.1") throw new Error("expected 5.1");
  if (stepLabel(1, 1, "2. Nested").title !== "Nested") throw new Error("strip step title");
  if (parseLeadingChapterNo("0.1 What is Cypress, Really")?.num !== "0.1") {
    throw new Error("0.1 titles keep a single chapter number");
  }
  if (parseLeadingChapterNo("A. Comparison table")?.num !== "A") {
    throw new Error("appendix letters are the chapter number");
  }
  return true;
}

function manualBody(
  meta: Record<string, unknown>,
  chapters: ChapterRecord[],
  paths: Record<string, string>
) {
  return {
    ...meta,
    chapters: chapters.map((c) => ({ ...c, sourceFile: paths[c.id] })),
  };
}

const testingTypesBody = manualBody(testingMeta as Record<string, unknown>, testingTypeChapters, testingTypePaths);
const playwrightBody = manualBody(playwrightMeta as Record<string, unknown>, playwrightChapters, playwrightPaths);
const cypressBody = manualBody(cypressMeta as Record<string, unknown>, cypressChapters, cypressPaths);
const hearthManualBody = manualBody(hearthManualMeta as Record<string, unknown>, hearthManualChapters, hearthManualPaths);
const jmeterBody = manualBody(jmeterMeta as Record<string, unknown>, jmeterChapters, jmeterPaths);
const sqlQaBody = manualBody(sqlQaMeta as Record<string, unknown>, sqlQaChapters, sqlQaPaths);

/** Builtin manuals. Listing + bodies. A folder is invisible until this file imports its chapters. */
export type ManualRegistryEntry = {
  id: string;
  title: string;
  tool: string;
  status: CatalogStatus;
  order: number;
  tags: string[];
  featured?: boolean;
  pinnable?: boolean;
  pinIcon?: string;
  body: Record<string, unknown>;
};

export const MANUALS: ManualRegistryEntry[] = [
  {
    id: "testing-types",
    title: "Testing Types & Levels",
    tool: "testing-types",
    status: "active",
    order: 1,
    tags: ["automation"],
    featured: false,
    pinnable: true,
    pinIcon: "🧪",
    body: testingTypesBody,
  },
  {
    id: "playwright",
    title: "Playwright with Python",
    tool: "playwright",
    status: "active",
    order: 2,
    tags: ["automation"],
    featured: true,
    pinnable: true,
    pinIcon: "🎭",
    body: playwrightBody,
  },
  {
    id: "cypress",
    title: "Cypress E2E Testing",
    tool: "cypress",
    status: "active",
    order: 3,
    tags: ["automation"],
    featured: false,
    pinnable: true,
    pinIcon: "🌲",
    body: cypressBody,
  },
  {
    id: "hearth-manual",
    title: "Hearth — Repository Manual",
    tool: "hearth",
    status: "active",
    order: 4,
    tags: ["foundations"],
    featured: false,
    pinnable: true,
    pinIcon: "🏠",
    body: hearthManualBody,
  },
  {
    id: "jmeter",
    title: "Apache JMeter",
    tool: "jmeter",
    status: "active",
    order: 5,
    tags: ["automation"],
    featured: false,
    pinnable: true,
    pinIcon: "📈",
    body: jmeterBody,
  },
  {
    id: "sql-qa",
    title: "SQL for QA",
    tool: "sql-qa",
    status: "active",
    order: 6,
    tags: ["automation"],
    featured: false,
    pinnable: true,
    pinIcon: "🗃️",
    body: sqlQaBody,
  },
];

export const activeManuals = () => MANUALS.filter((m) => m.status === "active");
export const activeManualSlugs = () => new Set(activeManuals().map((m) => m.id));
export const pinnableManuals = () =>
  activeManuals()
    .filter((m) => m.pinnable)
    .map((m) => ({
      id: `man-${m.id}`,
      title: m.title,
      slug: m.id,
      icon: m.pinIcon || "📘",
    }));
