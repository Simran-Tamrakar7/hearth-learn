"use client";

/* PAGE: /manuals  — catalog grid (this file). Reader: ./[slug]/page.tsx. Map: ./page_details-code_routes.md */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { MANUALS_DATA, findHearthManual, type ManualItem } from "@/app/manuals/types";
import { activeManualSlugs, genres, genreCategoryLabel } from "@/app/manuals/registry";
import { Compass, Search, BookOpen, ArrowRight, Pin, ExternalLink, Code2, Library, Lock, Users } from "lucide-react";
import {
  PinButton,
  subscribePinnedItems,
  isManualsCatalogPin,
  isShowcaseCatalogPin,
  PinnedItemMetadata,
  manualPinId,
} from "@/components/ui/PinButton";
import { applyManualOverlay, canCreatePrivateManual, canPublishShared, getUserManual, hiddenManualSlugs, manualAccessFor, manualContentReady, purgeRemovedManualCatalog, removeCatalogManual, subscribeUserManuals } from "@/app/manuals/features/local-storage";
import { subscribeCategories } from "@/app/manuals/features/categorization";
import { AddManualControl, ManualCard, RecentlyViewed } from "@/app/manuals/features/catalog";
import { usePermissions } from "@/lib/useAuthz";
import { CHAPTER_LEVELS, LEVEL_LABELS, countLevels, resolveChapterLevels, type LevelFilter } from "@/app/manuals/features/levels";

type GenreRow = {
  id: string;
  label: string;
  blurb: string;
  color: string;
  category: string;
};

const CATALOG_GENRES: GenreRow[] = (genres as { id: string; label: string; blurb: string; color: string }[]).map(
  (g) => ({
    id: g.id,
    label: g.label,
    blurb: g.blurb,
    color: g.color,
    category: genreCategoryLabel(g.id),
  })
);

function resolvePinnedManual(pin: PinnedItemMetadata, userManuals: ManualItem[]) {
  const fromUrl = pin.url?.match(/\/manuals\/([^/?#]+)/)?.[1];
  const fromId = String(pin.id || "").replace(/^man-/, "");
  const slug = fromUrl || fromId;
  const builtin = slug ? findHearthManual(slug) : undefined;
  const generated = slug ? userManuals.find((m) => m.slug === slug || m.id === `manual-${slug}`) || getUserManual(slug) : undefined;
  const manual = builtin || generated;
  return {
    ...pin,
    title: manual?.title || pin.title,
    category: pin.category || manual?.category,
    url: manual ? `/manuals/${manual.slug}` : pin.url || (slug ? `/manuals/${slug}` : "/manuals"),
    coverImage: manual?.coverImage,
  };
}

export default function ManualsCatalogPage() {
  const { toast } = useToast();
  const perms = usePermissions();
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedTag, setSelectedTag] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all");
  const [pinnedManuals, setPinnedManuals] = useState<ReturnType<typeof resolvePinnedManual>[]>([]);
  const [pinnedShowcase, setPinnedShowcase] = useState<PinnedItemMetadata[]>([]);
  const [userManuals, setUserManuals] = useState<ManualItem[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());
  const [categories, setCategories] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  /** library = shared/official manuals · mine = my private manuals · others = learners' private manuals (admin). */
  const [shelf, setShelf] = useState<"library" | "mine" | "others">("library");
  const [, setAccessTick] = useState(0);

  useEffect(() => {
    purgeRemovedManualCatalog();
    return subscribeUserManuals((items) => {
      setUserManuals(items);
      setAccessTick((t) => t + 1); // create/publish rights arrive with the manual list
      setHiddenSlugs(hiddenManualSlugs());
    });
  }, []);

  useEffect(() => subscribeCategories(setCategories), []);

  useEffect(() => {
    return subscribePinnedItems((allPins) => {
      setPinnedManuals(allPins.filter(isManualsCatalogPin).map((pin) => resolvePinnedManual(pin, userManuals)));
      setPinnedShowcase(allPins.filter(isShowcaseCatalogPin));
      setPinnedIds(new Set(allPins.filter(isManualsCatalogPin).map((p) => p.id)));
    });
  }, [userManuals]);

  const builtinCatalog = useMemo(
    () => MANUALS_DATA.filter((m) => activeManualSlugs().has(m.slug) && !hiddenSlugs.has(m.slug)),
    [hiddenSlugs]
  );
  const allManuals = useMemo(
    () => [...userManuals, ...builtinCatalog].map(applyManualOverlay),
    [userManuals, builtinCatalog]
  );
  // Which shelf a manual belongs on (built-ins are always shared/official).
  const shelfOf = (slug: string) => {
    const a = manualAccessFor(slug);
    if (a.visibility === "SHARED") return "library" as const;
    return a.isOwner ? ("mine" as const) : ("others" as const);
  };
  const shelfCounts = useMemo(() => {
    const counts = { library: 0, mine: 0, others: 0 };
    for (const m of allManuals) counts[shelfOf(m.slug)]++;
    return counts;
  }, [allManuals]);
  const catalogSource = useMemo(
    () => allManuals.filter((m) => shelfOf(m.slug) === shelf),
    [allManuals, shelf]
  );
  const isAdminView = canPublishShared();
  const shelves = [
    { id: "library" as const, label: "Learning Library", hint: "Official manuals for everyone", Icon: Library },
    { id: "mine" as const, label: "My Manuals", hint: "Private — only you (and the admin) can see these", Icon: Lock },
    ...(isAdminView ? [{ id: "others" as const, label: "Learners' manuals", hint: "Private manuals of other users (admin view)", Icon: Users }] : []),
  ];
  const canAddHere = shelf === "library" ? isAdminView : shelf === "mine" ? canCreatePrivateManual() || isAdminView : false;

  // Chapters per level for each manual (explicit level or derived from TOC position — features/levels.ts).
  const levelCountsBySlug = useMemo(
    () => new Map(catalogSource.map((m) => [m.slug, countLevels(resolveChapterLevels(m.chapters || []))])),
    [catalogSource]
  );

  const filteredManuals = catalogSource.filter((manual) => {
    if (levelFilter !== "all" && !levelCountsBySlug.get(manual.slug)?.[levelFilter]) return false;
    const matchesCategory = selectedCategory === "All" || manual.category === selectedCategory;
    const matchesTag = !selectedTag || (manual.tags || []).includes(selectedTag);
    const needle = searchQuery.trim().toLowerCase();
    const hay = `${manual.title} ${manual.description} ${manual.category} ${(manual.tags || []).join(" ")} ${manual.slug}`.toLowerCase();
    const matchesSearch = needle === "" || hay.includes(needle);
    return matchesCategory && matchesTag && matchesSearch;
  });
  const catalogManuals = filteredManuals;

  const genreByCategory = useMemo(
    () => Object.fromEntries(CATALOG_GENRES.filter((g) => g.id !== "all").map((g) => [g.category, g])),
    []
  );

  const grouped = useMemo(() => {
    const known = new Set(categories);
    const fromList = categories
      .map((c) => {
        const g = genreByCategory[c];
        return {
          id: g?.id || c,
          label: g?.label || c,
          blurb: g?.blurb || "",
          category: c,
          items: catalogManuals.filter((m) => m.category === c),
        };
      })
      .filter((g) => g.items.length > 0);
    const leftover = catalogManuals.filter((m) => !known.has(m.category));
    if (leftover.length) {
      fromList.push({ id: "other", label: "Other", blurb: "", category: "Other", items: leftover });
    }
    return fromList;
  }, [catalogManuals, categories, genreByCategory]);

  const sections = selectedCategory === "All" ? grouped : grouped.filter((g) => g.category === selectedCategory);
  const totalCount = catalogSource.length;
  const categoryTabs = [{ id: "all", label: "All", category: "All" }, ...categories.map((c) => ({ id: c, label: genreByCategory[c]?.label || c, category: c }))];

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F3] text-[#1C2A26]">
      <Navbar />

      <main className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-12 py-10 sm:py-12 w-full space-y-10 flex-1">
        <RecentlyViewed />
        {pinnedManuals.length > 0 && (
          <div className="space-y-4 bg-gradient-to-br from-white via-[#FAF7F2] to-[#FEF3C7]/40 border border-[#E7E0D3] rounded-3xl p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-xl font-bold text-[#1C2A26] flex items-center gap-2">
                <Pin className="w-5 h-5 text-[#D97706]" />
                <span>Your Pinned Manuals ({pinnedManuals.length})</span>
              </h2>
              <span className="text-xs text-[#8A9B95] font-semibold">Open the course</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {pinnedManuals.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#E7E0D3] rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-2xs hover:border-[#1C2A26] transition-all"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      {item.coverImage ? (
                        <img src={item.coverImage} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-[#D97706]" />
                      )}
                      <PinButton
                        itemId={item.id}
                        itemTitle={item.title}
                        itemCategory={item.category}
                        itemType="manual"
                        itemUrl={item.url}
                        itemIcon={item.icon}
                        variant="icon"
                      />
                    </div>
                    <h3 className="font-serif-display font-bold text-base text-[#1C2A26] line-clamp-1 pt-1">
                      {item.title}
                    </h3>
                    {item.category && (
                      <span className="text-[10px] font-bold text-[#D97706] uppercase tracking-wider block">
                        {item.category}
                      </span>
                    )}
                  </div>

                  <Link href={item.url || `/manuals/${item.id.replace(/^man-/, "")}`} className="block w-full">
                    <button
                      type="button"
                      className="inline-flex items-center justify-center gap-1.5 w-full h-9 px-3 rounded-xl bg-[#1C2A26] text-[#FAF7F2] text-xs font-semibold hover:bg-[#243530] transition-colors"
                    >
                      Open Manual
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {pinnedShowcase.length > 0 && (
          <div className="space-y-4 bg-gradient-to-br from-white via-[#FAF7F2] to-[#FEF3C7]/40 border border-[#E7E0D3] rounded-3xl p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-xl font-bold text-[#1C2A26] flex items-center gap-2">
                <Pin className="w-5 h-5 text-[#D97706]" />
                <span>Pinned Showcase Links ({pinnedShowcase.length})</span>
              </h2>
              <span className="text-xs text-[#8A9B95] font-semibold">Opens in a new tab</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {pinnedShowcase.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#E7E0D3] rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-2xs hover:border-[#1C2A26] transition-all"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Code2 className="w-4 h-4 text-[#D97706]" />
                      <PinButton
                        itemId={item.id}
                        itemTitle={item.title}
                        itemCategory={item.category}
                        itemType="showcase"
                        itemUrl={item.url}
                        itemIcon={item.icon}
                        variant="icon"
                      />
                    </div>
                    <h3 className="font-serif-display font-bold text-base text-[#1C2A26] truncate pt-1">
                      {item.title}
                    </h3>
                    {item.category && (
                      <span className="text-[10px] font-bold text-[#D97706] uppercase tracking-wider block">
                        {item.category}
                      </span>
                    )}
                    <p className="text-[11px] font-semibold text-[#D97706] truncate">
                      {item.url.replace(/^https?:\/\//, "")}
                    </p>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 w-full h-9 px-3 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#b45309] transition-colors"
                  >
                    Open Link
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-gradient-to-br from-white via-[#FAF7F2] to-[#F5EFE6] border border-[#E7E0D3] rounded-3xl p-8 sm:p-12 space-y-6 shadow-sm relative overflow-hidden">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
            <div className="space-y-4 w-full">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="amber" icon={<Compass className="w-3.5 h-3.5" />}>
                  COURSE CATALOGUE · MASTER MANUALS
                </Badge>
                <span className="text-xs font-semibold text-[#8A9B95]">
                  {totalCount} Manuals • {categories.length} Categories
                </span>
              </div>

              <h1 className="font-serif-display text-2xl sm:text-4xl font-bold text-[#1C2A26] tracking-tight leading-tight">
                Manuals
              </h1>

              <p className="text-xs sm:text-sm text-[#52635E] leading-relaxed">
                Pathwise paths, grouped by craft — open a category, then work it chapter by chapter.
              </p>
            </div>
            {perms.canCreate && canAddHere ? (
              <AddManualControl existing={allManuals} visibility={shelf === "library" ? "SHARED" : "PRIVATE"} />
            ) : null}
          </div>

          <div className="pt-1 sm:max-w-md">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8A9B95] absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Testing Types, Cypress, agile, design…"
                className="w-full h-11 pl-11 pr-4 text-xs sm:text-sm bg-white border border-[#E7E0D3] rounded-2xl focus:outline-none focus:border-[#D97706] shadow-xs"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Manual shelves">
            {shelves.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={shelf === id}
                onClick={() => setShelf(id)}
                className={`inline-flex items-center gap-2 px-4 h-10 rounded-2xl text-xs sm:text-sm font-bold transition-all ${
                  shelf === id
                    ? "bg-[#1C2A26] text-[#FAF7F2] shadow-xs"
                    : "bg-white border border-[#E7E0D3] text-[#52635E] hover:text-[#1C2A26]"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
                <span className={`text-[10px] px-1.5 rounded-full ${shelf === id ? "bg-white/15" : "bg-[#FAF7F2]"}`}>{shelfCounts[id]}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-[#52635E]">
            {shelves.find((s) => s.id === shelf)?.hint}
            {shelf === "library" && !isAdminView ? " · read-only" : ""}
            {shelf === "mine" && !canCreatePrivateManual() && !isAdminView && manualContentReady()
              ? " · ask the admin for the Create permission to make your own manuals"
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E0D3] pb-3 overflow-x-auto" role="tablist" aria-label="Categories">
          {categoryTabs.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.category}
              onClick={() => setSelectedCategory(cat.category)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                selectedCategory === cat.category
                  ? "bg-[#1C2A26] text-[#FAF7F2] shadow-xs"
                  : "bg-white border border-[#E7E0D3] text-[#52635E] hover:text-[#1C2A26] hover:bg-[#FAF7F2]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 -mt-6" role="radiogroup" aria-label="Filter manuals by chapter level">
          <span className="text-[11px] font-bold text-[#8A9B95] mr-1">Level</span>
          {(["all", ...CHAPTER_LEVELS] as LevelFilter[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              role="radio"
              aria-checked={levelFilter === lvl}
              onClick={() => setLevelFilter(lvl)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                levelFilter === lvl
                  ? "bg-[#1C2A26] text-[#FAF7F2] border-[#1C2A26]"
                  : "bg-white text-[#52635E] border-[#E7E0D3] hover:text-[#1C2A26] hover:border-[#D97706]"
              }`}
            >
              {lvl === "all" ? "All levels" : LEVEL_LABELS[lvl]}
            </button>
          ))}
        </div>
        {selectedTag ? (
          <div className="flex items-center gap-2 -mt-6">
            <span className="text-xs text-[#52635E]">Filtered by tag</span>
            <button
              type="button"
              onClick={() => setSelectedTag("")}
              className="px-2 py-0.5 rounded-full bg-[#1C2A26] text-[#FAF7F2] text-[10px] font-bold"
            >
              {selectedTag} ×
            </button>
          </div>
        ) : null}

        {sections.length === 0 && pinnedManuals.length === 0 ? (
          <p className="text-[#52635E]">
            {totalCount === 0 && shelf === "mine"
              ? "You have no private manuals yet."
              : totalCount === 0
                ? "No manuals here yet."
                : "Nothing matches — try another word."}
          </p>
        ) : (
          sections.map((g) => (
            <section key={g.id} className="space-y-3.5">
              <div className="space-y-0.5">
                <h2 className="font-serif-display text-lg sm:text-xl font-bold text-[#1C2A26]">{g.label}</h2>
                <p className="text-xs text-[#52635E]">{g.blurb}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {g.items.map((manual) => (
                  <ManualCard
                    key={manual.id}
                    manual={manual}
                    pinned={pinnedIds.has(manualPinId(manual.slug))}
                    level={levelFilter === "all" ? undefined : levelFilter}
                    levelCount={levelFilter === "all" ? undefined : levelCountsBySlug.get(manual.slug)?.[levelFilter]}
                    canEdit={perms.canEdit && manualAccessFor(manual.slug).canEdit}
                    canDelete={perms.canDelete && manualAccessFor(manual.slug).canDelete}
                    visibility={manualAccessFor(manual.slug).visibility}
                    ownerName={shelf === "others" ? manualAccessFor(manual.slug).ownerName : null}
                    onTagClick={setSelectedTag}
                    onDelete={() => {
                      const kind = removeCatalogManual(manual.slug);
                      if (!kind) return;
                      toast({
                        type: "info",
                        title: kind === "deleted" ? "Manual deleted" : "Removed from catalog",
                        description: `Removed “${manual.title}”.`,
                      });
                    }}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </main>
    </div>
  );
}
