"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { SquarePen, MoreVertical, Plus, ArrowRight, BookOpen, Clock, Pin, X, Trash2, Lock, BadgeCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { PinButton, manualPinId, togglePinnedItem } from "@/components/ui/PinButton";
import { useToast } from "@/components/ui/Toast";
import { useTheme } from "@/context/ThemeContext";
import type { ManualItem } from "@/app/manuals/types";
import { createManual, emptyManual, getUserManuals, type Visibility } from "@/app/manuals/features/local-storage";
import { isKeptBuiltinSlug } from "@/app/manuals/registry";
import {
  MANUAL_TITLE_MAX,
  findTitleClash,
  slugifyManualTitle,
  uniqueManualSlug,
  validateNewManual,
  type ExistingManual,
  type NewManualErrors,
} from "@/app/manuals/features/addManual";
import { usePermissions } from "@/lib/useAuthz";
import { LEVEL_LABELS, type ChapterLevel } from "@/app/manuals/features/levels";
import { appUserId, isScopeReady, subscribeUserScope } from "@/lib/userScope";
import { listedCategories, subscribeCategories, TagInput } from "@/app/manuals/features/categorization";
import { getRecentManuals, getResume, type RecentManual } from "@/lib/readerMemory";

export type KebabItem = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
};

export function kebabItems(items: Array<KebabItem | false | null | undefined>): KebabItem[] {
  return items.filter((x): x is KebabItem => Boolean(x));
}

export function KebabMenu({ items, label, compact }: { items: KebabItem[]; label: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!items.length) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`${compact ? "p-1" : "p-2"} rounded-xl bg-white/90 text-[#8A9B95] hover:text-[#1C2A26] hover:bg-white border border-[#E7E0D3]`}
      >
        <MoreVertical className={compact ? "w-3.5 h-3.5" : "w-4 h-4"} />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1 z-30 min-w-[11rem] rounded-xl border border-[#E7E0D3] bg-white py-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (item.disabled) return;
                setOpen(false);
                item.onClick();
              }}
              className={`w-full text-left px-3 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                item.danger ? "text-rose-700 hover:bg-rose-50" : "text-[#1C2A26] hover:bg-[#FAF7F2]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ManualCard({
  manual,
  pinned,
  onDelete,
  onTagClick,
  canEdit,
  canDelete,
  level,
  levelCount,
  visibility,
  ownerName,
}: {
  manual: ManualItem;
  /** SHARED = official (Learning Library), PRIVATE = someone's own manual. */
  visibility?: Visibility;
  /** Shown on private manuals that belong to someone else (admin view). */
  ownerName?: string | null;
  pinned?: boolean;
  /** Catalog level filter: card shows "N <level> chapters" and opens the reader pre-filtered. */
  level?: ChapterLevel;
  levelCount?: number;
  onDelete?: () => void;
  onTagClick?: (tag: string) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const pinId = manualPinId(manual.slug);
  const href = level ? `/manuals/${manual.slug}?level=${level}` : `/manuals/${manual.slug}`;

  return (
    <motion.div whileHover={{ y: -6, scale: 1.02 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
      <div className="relative h-full">
        <div className="absolute top-4 right-4 z-20 flex items-center gap-1">
          {canEdit ? (
            <Link
              href={`/manuals/${manual.slug}?edit=1`}
              title={`Edit ${manual.title}`}
              aria-label={`Edit ${manual.title}`}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E7E0D3] bg-white text-[#52635E] hover:text-[#1C2A26] hover:border-[#D97706]"
            >
              <SquarePen className="w-3.5 h-3.5" />
            </Link>
          ) : null}
          {canDelete && onDelete && !isKeptBuiltinSlug(manual.slug) ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete “${manual.title}”? This cannot be undone.`)) onDelete();
              }}
              title={`Delete ${manual.title}`}
              aria-label={`Delete ${manual.title}`}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E7E0D3] bg-white text-[#52635E] hover:text-red-600 hover:border-red-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ) : null}
          <PinButton
            itemId={pinId}
            itemTitle={manual.title}
            itemCategory={manual.category}
            itemType="manual"
            itemUrl={`/manuals/${manual.slug}`}
            variant="icon"
          />
        </div>
        <Link href={href} className="block h-full">
          <Card
            variant="default"
            hoverable={true}
            className={`h-full border-[#E7E0D3] bg-white rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-lg transition-all group p-0 ${
              pinned ? "ring-2 ring-[#D97706]/70 border-[#D97706]" : ""
            }`}
          >
            <div>
              <div className="h-40 relative overflow-hidden bg-[#FAF7F2]">
                <img
                  src={manual.coverImage}
                  alt={manual.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-[#1C2A26] text-[#D97706] text-[10px] font-bold uppercase tracking-wider shadow-2xs">
                  {manual.category}
                </span>
                {visibility ? (
                  <span
                    title={visibility === "SHARED" ? "Official manual — visible to everyone" : "Private — only you and the admin can see it"}
                    className={`absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-2xs ${
                      visibility === "SHARED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {visibility === "SHARED" ? <BadgeCheck className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {visibility === "SHARED" ? "Official" : ownerName ? `Private · ${ownerName}` : "Private"}
                  </span>
                ) : null}
                {pinned && (
                  <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706] text-[10px] font-bold uppercase tracking-wider">
                    <Pin className="w-3 h-3 fill-current" /> Pinned
                  </span>
                )}
              </div>
              <div className="p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#8A9B95] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#D97706]" /> {manual.chapterCount} Chapters
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#D97706]" /> {manual.estimatedTime}
                  </span>
                </div>
                {level && levelCount ? (
                  <span className="inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide bg-[#FAF7F2] border-[#E7E0D3] text-[#1C2A26]">
                    {levelCount} {LEVEL_LABELS[level]} chapter{levelCount === 1 ? "" : "s"}
                  </span>
                ) : null}
                <div className="space-y-1">
                  <h2 className="font-serif-display text-lg font-bold text-[#1C2A26] group-hover:text-[#D97706] transition-colors leading-snug">
                    {manual.title}
                  </h2>
                  <p className="text-xs text-[#52635E] line-clamp-2 leading-relaxed">{manual.description}</p>
                </div>
                {(manual.tags || []).length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {(manual.tags || []).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onTagClick?.(tag);
                        }}
                        className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E7E0D3] text-[10px] font-bold text-[#52635E] hover:border-[#D97706] hover:text-[#D97706]"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            <div className="p-4 sm:p-5 pt-0 border-t border-transparent group-hover:border-[#FAF7F2] transition-colors">
              <div className="pt-2.5 flex items-center justify-between text-xs font-bold text-[#1C2A26] group-hover:text-[#D97706]">
                <span>Open Manual</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </Card>
        </Link>
      </div>
    </motion.div>
  );
}

export function AddManualControl({
  existing = [],
  visibility = "PRIVATE",
}: {
  existing?: ExistingManual[];
  /** SHARED: official manual in the Learning Library (admin). PRIVATE: in My Manuals. */
  visibility?: Visibility;
}) {
  const router = useRouter();
  const { primaryColor } = useTheme();
  const { toast } = useToast();
  const perms = usePermissions();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [coverImage, setCoverImage] = useState("");
  const [errors, setErrors] = useState<NewManualErrors>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [cats, setCats] = useState<string[]>(() => listedCategories());
  const nameRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => subscribeCategories(setCats), []);
  useEffect(() => {
    if (open) nameRef.current?.focus();
  }, [open]);

  const defaultCategory = cats.includes("Foundations") ? "Foundations" : cats[0] || "Foundations";
  const effectiveCategory = cats.includes(category) ? category : defaultCategory;
  const allExisting = (): ExistingManual[] => [...existing, ...getUserManuals()];
  const clash = findTitleClash(title, allExisting());

  function reset() {
    setTitle("");
    setDescription("");
    setCategory("");
    setTags([]);
    setCoverImage("");
    setErrors({});
  }

  function close() {
    setOpen(false);
    reset();
    // Return focus to the trigger once it re-renders.
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    const list = allExisting();
    const found = validateNewManual({ title, coverImage }, list);
    setErrors(found);
    if (found.title) {
      nameRef.current?.focus();
      return;
    }
    if (found.coverImage) {
      coverRef.current?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const name = title.trim();
    const slug = uniqueManualSlug(`user-${slugifyManualTitle(name)}`, list.map((m) => m.slug));
    let saved;
    try {
      saved = await createManual(
        emptyManual(name, {
          slug,
          category: effectiveCategory,
          tags,
          description,
          coverImage: coverImage.trim() || undefined,
        }),
        visibility
      );
    } catch (error) {
      toast({ type: "error", title: "Manual not created", description: error instanceof Error ? error.message : "Please try again." });
      busyRef.current = false;
      setBusy(false);
      return;
    }
    toast({
      type: "success",
      title: visibility === "SHARED" ? "Official manual created" : "Private manual created",
      description: `“${saved.title}” is ready — add your first chapter.`,
    });
    setOpen(false);
    reset();
    router.push(`/manuals/${saved.slug}?edit=1`);
    // Component may stay mounted until navigation completes; release the guard shortly after.
    setTimeout(() => {
      busyRef.current = false;
      setBusy(false);
    }, 1500);
  }

  if (!perms.canCreate) return null;

  if (!open) {
    return (
      <button
        ref={triggerRef}
        type="button"
        aria-label="Add manual"
        aria-expanded={false}
        aria-controls={formId}
        onClick={() => setOpen(true)}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-2xl text-[#FAF7F2] text-xs font-semibold hover:opacity-90 shadow-xs"
        style={{ backgroundColor: primaryColor }}
      >
        <Plus className="w-5 h-5" />
        <span>{visibility === "SHARED" ? "New official manual" : "New private manual"}</span>
      </button>
    );
  }

  const fieldCls = (bad?: boolean) =>
    `w-full px-3 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#D97706]/30 ${
      bad ? "border-rose-400 focus:border-rose-500" : "border-[#E7E0D3] focus:border-[#D97706]"
    }`;
  const titleError = errors.title;
  const liveClash = !errors.title && clash ? clash : undefined;

  return (
    <form
      id={formId}
      onSubmit={submit}
      noValidate
      aria-label="New manual"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
      className="shrink-0 w-full sm:w-96 flex flex-col gap-3 p-4 bg-white border border-[#E7E0D3] rounded-2xl shadow-sm"
    >
      <div className="flex items-center justify-between">
        <p className="font-serif-display text-base font-bold text-[#1C2A26]">New manual</p>
        <button type="button" onClick={close} aria-label="Cancel new manual" className="p-1 rounded-lg text-[#8A9B95] hover:text-[#1C2A26]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${formId}-title`} className="text-[11px] font-bold text-[#52635E]">
          Name <span className="text-rose-600">*</span>
        </label>
        <input
          id={`${formId}-title`}
          ref={nameRef}
          value={title}
          maxLength={MANUAL_TITLE_MAX + 20}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((x) => ({ ...x, title: undefined }));
          }}
          placeholder="e.g. API Testing Basics"
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError || liveClash ? `${formId}-title-msg` : undefined}
          className={`${fieldCls(Boolean(titleError))} h-11`}
        />
        {titleError || liveClash ? (
          <p id={`${formId}-title-msg`} role={titleError ? "alert" : undefined} className={`text-[11px] ${titleError ? "text-rose-700" : "text-amber-700"}`}>
            {titleError || "A manual with this name already exists."}{" "}
            {clash ? (
              <Link href={`/manuals/${clash.slug}`} className="font-bold underline">
                Open it
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="space-y-1">
        <label htmlFor={`${formId}-desc`} className="text-[11px] font-bold text-[#52635E]">
          Short description <span className="font-normal text-[#8A9B95]">(optional)</span>
        </label>
        <textarea
          id={`${formId}-desc`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            // Enter submits like the other fields; Shift+Enter adds a line break.
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={2}
          maxLength={240}
          placeholder="What will readers learn?"
          className={`${fieldCls()} py-2 resize-none`}
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${formId}-cat`} className="text-[11px] font-bold text-[#52635E]">
          Category
        </label>
        <select
          id={`${formId}-cat`}
          value={effectiveCategory}
          onChange={(e) => setCategory(e.target.value)}
          className={`${fieldCls()} h-10`}
        >
          {cats.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <span className="text-[11px] font-bold text-[#52635E]">
          Tags <span className="font-normal text-[#8A9B95]">(optional — Enter to add)</span>
        </span>
        <TagInput tags={tags} onChange={setTags} />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${formId}-cover`} className="text-[11px] font-bold text-[#52635E]">
          Cover image URL <span className="font-normal text-[#8A9B95]">(optional — a default cover is used)</span>
        </label>
        <input
          id={`${formId}-cover`}
          ref={coverRef}
          type="url"
          inputMode="url"
          value={coverImage}
          onChange={(e) => {
            setCoverImage(e.target.value);
            if (errors.coverImage) setErrors((x) => ({ ...x, coverImage: undefined }));
          }}
          placeholder="https://…"
          aria-invalid={Boolean(errors.coverImage)}
          aria-describedby={errors.coverImage ? `${formId}-cover-msg` : undefined}
          className={`${fieldCls(Boolean(errors.coverImage))} h-10`}
        />
        {errors.coverImage ? (
          <p id={`${formId}-cover-msg`} role="alert" className="text-[11px] text-rose-700">
            {errors.coverImage}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" onClick={close} className="h-10 px-4 rounded-xl border border-[#E7E0D3] text-xs font-semibold text-[#52635E] hover:text-[#1C2A26]">
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="h-10 px-4 rounded-xl text-[#FAF7F2] text-xs font-semibold hover:opacity-90 shadow-xs disabled:opacity-60"
          style={{ backgroundColor: primaryColor }}
        >
          {busy ? "Creating…" : "Create & open"}
        </button>
      </div>
    </form>
  );
}

export function RecentlyViewed() {
  // Re-read when the signed-in user scope changes; "" on the server so hydration matches.
  const scope = useSyncExternalStore(
    subscribeUserScope,
    () => (isScopeReady() ? appUserId() : ""),
    () => ""
  );
  const { recent, resumeSlug, resumeIndex } = useMemo(() => {
    const list: RecentManual[] = scope ? getRecentManuals() : [];
    const first = list[0];
    const r = first ? getResume(first.slug) : null;
    return { recent: list, resumeSlug: r ? first.slug : null, resumeIndex: r ? r.chapterIndex ?? 0 : null };
  }, [scope]);

  if (!recent.length) return null;

  return (
    <section className="space-y-3">
      {resumeSlug ? (
        <Link
          href={`/manuals/${resumeSlug}`}
          className="block p-4 rounded-2xl bg-[#1C2A26] text-[#FAF7F2]"
        >
          <p className="text-[10px] uppercase tracking-widest text-amber-300 font-bold">Continue where you left off</p>
          <p className="font-serif-display text-lg font-bold mt-1">{recent.find((r) => r.slug === resumeSlug)?.title}</p>
          <p className="text-xs opacity-80">Chapter {(resumeIndex || 0) + 1}</p>
        </Link>
      ) : null}
      <div>
        <h2 className="font-serif-display text-xl font-bold text-[#1C2A26]">Recently viewed</h2>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {recent.map((r) => (
            <Link
              key={r.slug}
              href={`/manuals/${r.slug}`}
              className="min-w-[180px] p-3 rounded-xl bg-white border border-[#E7E0D3] text-sm font-semibold"
            >
              {r.title}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
