/**
 * OpenAPI 3.1 description of every route under src/app/api/** (served by GET /api/openapi,
 * rendered at /api-docs). Shapes are taken from the handlers — update this file whenever a
 * route.ts request/response changes.
 */

type Obj = Record<string, unknown>;
type Auth = "public" | "session" | "admin";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Obj, description = "OK") => ({ description, content: { "application/json": { schema } } });
const err = (description: string) => json(ref("Error"), description);
const body = (schema: Obj, required = true) => ({ required, content: { "application/json": { schema } } });
const str = (description?: string, extra: Obj = {}) => ({ type: "string", ...(description ? { description } : {}), ...extra });
const bool = (description?: string) => ({ type: "boolean", ...(description ? { description } : {}) });
const num = (description?: string) => ({ type: "number", ...(description ? { description } : {}) });
const int = (description?: string) => ({ type: "integer", ...(description ? { description } : {}) });
const arr = (items: Obj) => ({ type: "array", items });
const obj = (properties: Obj, required: string[] = [], extra: Obj = {}) => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  ...extra,
});
const anyObj = (description?: string) => ({ type: "object", additionalProperties: true, ...(description ? { description } : {}) });
const query = (name: string, description: string, required = false, schema: Obj = { type: "string" }) => ({
  name,
  in: "query",
  required,
  description,
  schema,
});

const OK = json(obj({ ok: { type: "boolean", const: true } }, ["ok"]));
const ROOM_OFF = 'Room disabled by an admin in site features — `{ "error": "This room is turned off" }`. Admins bypass.';

/** Responses the middleware (src/proxy.ts) can return before the handler runs. */
function gateResponses(auth: Auth, extra403?: string): Obj {
  if (auth === "public") return {};
  const forbidden = [
    "Account not ACTIVE (PENDING/REJECTED)",
    auth === "admin" ? "not an admin" : null,
    extra403 || null,
  ]
    .filter(Boolean)
    .join("; or ");
  return {
    "401": err("Not signed in (answered by middleware as JSON)."),
    "403": err(`Forbidden: ${forbidden}.`),
  };
}

function op(o: {
  tag: string;
  summary: string;
  description?: string;
  auth: Auth;
  forbidden?: string;
  parameters?: Obj[];
  requestBody?: Obj;
  responses: Obj;
  operationId: string;
}): Obj {
  const authNote =
    o.auth === "public"
      ? "**Auth:** public (no session required)."
      : o.auth === "admin"
        ? "**Auth:** signed-in ACTIVE admin (role ADMIN)."
        : "**Auth:** signed-in ACTIVE user.";
  return {
    tags: [o.tag],
    operationId: o.operationId,
    summary: o.summary,
    description: [authNote, o.forbidden ? `**Also 403 when:** ${o.forbidden}.` : "", o.description || ""]
      .filter(Boolean)
      .join("\n\n"),
    ...(o.auth === "public" ? { security: [] } : {}),
    ...(o.parameters ? { parameters: o.parameters } : {}),
    ...(o.requestBody ? { requestBody: o.requestBody } : {}),
    responses: { ...gateResponses(o.auth, o.forbidden), ...o.responses },
  };
}

const PERMISSION_PROPS = {
  canCreate: bool(),
  canEdit: bool(),
  canDelete: bool(),
  canMerge: bool(),
  canReorder: bool(),
  canUseAI: bool(),
};

const schemas: Obj = {
  Error: obj({ error: str() }, ["error"]),
  Permissions: obj(PERMISSION_PROPS, Object.keys(PERMISSION_PROPS)),
  Status: str("Account status", { enum: ["ACTIVE", "PENDING", "REJECTED"] }),
  SiteFeatures: obj(
    {
      watchDesk: bool(),
      library: bool(),
      lifeLab: bool(),
      notes: bool(),
      aiCoach: bool(),
      breakRoom: bool(),
      cookbook: bool(),
      onboarding: bool(),
      analytics: bool(),
      chapterStudio: bool(),
    },
    [],
    { description: "Global room flags (SiteConfig id=`site`). Defaults are all `true`." }
  ),
  Streak: obj({ currentCount: int(), longestCount: int(), lastCheckIn: str(undefined, { format: "date-time" }) }),
  Badge: obj({
    id: str(),
    userId: str(),
    name: str(),
    title: str(),
    description: str(),
    icon: str(),
    earnedAt: str(undefined, { format: "date-time" }),
  }),
  Chapter: obj({
    id: str(),
    trailId: str(),
    title: str(),
    order: int(),
    content: str(),
    estimatedMinutes: int(),
  }),
  Trail: obj(
    {
      id: str(),
      slug: str(),
      title: str(),
      category: str(),
      description: str(),
      difficulty: str(),
      estimatedHours: num(),
      icon: str(),
      coverImage: str(),
      createdAt: str(undefined, { format: "date-time" }),
    },
    [],
    { additionalProperties: true }
  ),
  TrailWithProgress: {
    allOf: [
      ref("Trail"),
      obj({
        chapters: arr(obj({ id: str(), title: str(), estimatedMinutes: int(), order: int() })),
        completedCount: int(),
        totalChapters: int(),
        progressPercent: num(),
      }),
    ],
  },
  Note: obj({
    id: str(),
    userId: str(),
    title: str(),
    body: str(),
    tags: str("Comma-ish string, default `general`"),
    trailId: { type: ["string", "null"] },
    trail: { anyOf: [ref("Trail"), { type: "null" }] },
    createdAt: str(undefined, { format: "date-time" }),
    updatedAt: str(undefined, { format: "date-time" }),
  }),
  ManualHighlight: obj({
    id: str(),
    userId: str(),
    chapterId: str(),
    tabType: str(undefined, { enum: ["fullContent", "summary", "activities", "aiSummary"] }),
    text: str(),
    color: str(undefined, { enum: ["yellow", "green", "pink", "blue"] }),
    start: int(),
    reviewLater: bool(),
    reviewAt: { type: ["string", "null"], format: "date-time" },
    createdAt: str(undefined, { format: "date-time" }),
  }),
  ShowcaseLink: obj({ label: str(), url: str() }, ["url"]),
  ShowcaseItem: obj({
    id: str(),
    title: str(),
    description: str(),
    category: str(),
    visibility: str(undefined, { enum: ["PUBLIC", "PRIVATE"] }),
    thumbnail: str(),
    links: arr(ref("ShowcaseLink")),
    sortOrder: int(),
    author: obj({ id: str(), name: { type: ["string", "null"] }, email: str(), image: { type: ["string", "null"] } }),
  }),
  LifeLabAttempt: obj({
    id: str(),
    userId: str(),
    arenaId: str(),
    prompt: str(),
    answer: str(),
    scores: str("JSON string of the STAR scores"),
    xp: int(),
    createdAt: str(undefined, { format: "date-time" }),
  }),
  AdminUser: obj({
    id: str(),
    email: str(),
    name: { type: ["string", "null"] },
    role: str(undefined, { enum: ["USER", "EDITOR", "MANAGER", "ADMIN"] }),
    status: ref("Status"),
    permissions: ref("Permissions"),
    createdAt: str(undefined, { format: "date-time" }),
    protected: bool("True for the single reserved `admin` account"),
  }),
  AdminUserDetail: {
    allOf: [
      ref("AdminUser"),
      obj({
        image: { type: ["string", "null"] },
        lastActiveAt: { type: ["string", "null"], format: "date-time" },
        streak: int(),
        highlightCount: int(),
        badgeCount: int(),
        showcaseCount: int(),
        attemptCount: int(),
        trailChaptersDone: int(),
        prefs: anyObj("Parsed User.prefs"),
        activity: obj({
          highlights: int(),
          showcase: int(),
          lifeLabAttempts: int(),
          lastActiveAt: { type: ["string", "null"] },
          streak: int(),
          studyMinutes: int("trail chapters done × 15"),
          badges: arr(str()),
          pinned: arr(str()),
          progress: anyObj(),
        }),
      }),
    ],
  },
  AIText: obj({ text: str(), usedAI: bool() }, ["text", "usedAI"]),
};

const AI_FORBIDDEN = (room: string) => `user lacks permission \`canUseAI\`; or ${ROOM_OFF.replace("Room", `Room \`${room}\``)}`;


const MANUAL_DTO = obj({
  id: str("`manual-<slug>`"),
  slug: str(),
  source: str("BUILTIN (official manual in code) or USER (made in the app)", { enum: ["BUILTIN", "USER"] }),
  visibility: str("SHARED = everyone signed in; PRIVATE = owner + admin", { enum: ["SHARED", "PRIVATE"] }),
  ownerId: str("Creator of a USER manual; null for BUILTIN"),
  ownerName: str(),
  version: int("Send back as baseVersion when saving"),
  updatedAt: str(),
  access: obj({ canEdit: bool(), canDelete: bool(), isOwner: bool() }),
  data: anyObj("ManualItem (USER) or official edits (BUILTIN); chapters live here"),
});

const paths: Obj = {
  /* ---------------- Auth ---------------- */
  "/api/auth/{nextauth}": {
    parameters: [
      {
        name: "nextauth",
        in: "path",
        required: true,
        description: "next-auth catch-all segment(s): `session`, `csrf`, `providers`, `signin/{provider}`, `callback/{provider}`, `signout`, `error`.",
        schema: { type: "string" },
      },
    ],
    get: op({
      tag: "Auth",
      operationId: "nextAuthGet",
      auth: "public",
      summary: "next-auth GET endpoints (catch-all)",
      description: "Handled by `NextAuth(authOptions)` (src/lib/auth.ts). Providers: Credentials, Google (when configured).",
      responses: { "200": { description: "next-auth response (JSON or redirect)" } },
    }),
    post: op({
      tag: "Auth",
      operationId: "nextAuthPost",
      auth: "public",
      summary: "next-auth POST endpoints (catch-all)",
      description: "Sign-in callbacks and sign-out. Requires the CSRF token from `GET /api/auth/csrf`.",
      responses: { "200": { description: "next-auth response (JSON or redirect)" } },
    }),
  },
  "/api/auth/session": {
    get: op({
      tag: "Auth",
      operationId: "getSession",
      auth: "public",
      summary: "Current session (next-auth)",
      responses: {
        "200": json(
          obj({
            user: obj({ id: str(), name: str(), email: str(), image: str(), role: str(), status: ref("Status"), permissions: ref("Permissions"), mustChangePassword: bool() }, [], {
              additionalProperties: true,
            }),
            expires: str(),
          }),
          "Session, or `{}` when signed out"
        ),
      },
    }),
  },
  "/api/auth/csrf": {
    get: op({
      tag: "Auth",
      operationId: "getCsrf",
      auth: "public",
      summary: "CSRF token for next-auth POSTs",
      responses: { "200": json(obj({ csrfToken: str() })) },
    }),
  },
  "/api/auth/providers": {
    get: op({
      tag: "Auth",
      operationId: "getProviders",
      auth: "public",
      summary: "Configured sign-in providers",
      responses: { "200": json(anyObj("Map of provider id → { id, name, type, signinUrl, callbackUrl }")) },
    }),
  },
  "/api/auth/callback/credentials": {
    post: op({
      tag: "Auth",
      operationId: "signInCredentials",
      auth: "public",
      summary: "Sign in with email, phone number or the admin username + password",
      description:
        "Form-encoded. Fails (error query on redirect) when the account is PENDING (`Your account is waiting for admin approval`), REJECTED, missing, or the password is wrong. Sets the `next-auth.session-token` cookie on success.",
      requestBody: {
        required: true,
        content: {
          "application/x-www-form-urlencoded": {
            schema: obj({ email: str("Email, phone number (98XXXXXXXX / +977…, normalized server-side) or the reserved admin username"), password: str(), csrfToken: str(), callbackUrl: str(), json: str(undefined, { example: "true" }) }, ["email", "password", "csrfToken"]),
          },
        },
      },
      responses: { "200": { description: "JSON `{ url }` when `json=true`" }, "302": { description: "Redirect" } },
    }),
  },
  "/api/auth/register": {
    post: op({
      tag: "Auth",
      operationId: "register",
      auth: "public",
      summary: "Sign up (account starts PENDING)",
      description: "Every signup is created with status PENDING and no permissions; an admin must approve it in /admin before the user can sign in. Email is lower-cased. Optional phone is normalized to `+<country><number>` (default country PHONE_DEFAULT_COUNTRY_CODE, 977) and must be unique. Sends a 'signup received' email to the user and, if ADMIN_NOTIFY_EMAIL is set, a heads-up to that inbox.",
      requestBody: body(obj({ name: str("Optional, max 80 chars"), email: str(undefined, { format: "email" }), phone: str("Optional; 7–15 digits, local or international"), password: str(undefined, { minLength: 8 }) }, ["email", "password"])),
      responses: {
        "201": json(
          obj({
            message: str(undefined, { example: "Signup received. An admin will approve your account." }),
            pending: bool(),
            user: obj({ id: str(), email: str(), name: str(), status: ref("Status") }),
          }),
          "Created"
        ),
        "400": err("Missing email/password, password < 8 chars, invalid email or phone, or email/phone already used"),
        "500": err("Internal server error"),
      },
    }),
  },
  "/api/auth/forgot": {
    post: op({
      tag: "Auth",
      operationId: "forgotPassword",
      auth: "public",
      summary: "Email a 6-digit reset code",
      description: "`email` may be an email or a phone number; the code always goes to the account's email. Same generic message whether or not the account exists; when it does, `sentTo` is the masked address. Outside production, when email sending is not configured, the response includes `devCode`.",
      requestBody: body(obj({ email: str("Email or phone number") }, ["email"])),
      responses: {
        "200": json(obj({ ok: bool(), message: str(), sentTo: str("Masked email, e.g. s****n@gmail.com (only when the account exists)"), devCode: str("Dev only, when mail is not configured") })),
        "400": err("Body is not JSON"),
        "429": err("Resend rate limit hit"),
        "503": err("Email could not be sent (production)"),
      },
    }),
  },
  "/api/auth/verify-code": {
    post: op({
      tag: "Auth",
      operationId: "verifyResetCode",
      auth: "public",
      summary: "Exchange the emailed code for a reset token",
      requestBody: body(obj({ email: str("Same email or phone used for /forgot"), code: str("6 digits", { pattern: "^\\d{6}$" }) }, ["email", "code"])),
      responses: {
        "200": json(obj({ ok: bool(), resetToken: str() })),
        "400": err("Bad JSON, malformed code, invalid/expired code, incorrect code, or too many attempts"),
      },
    }),
  },
  "/api/auth/reset": {
    post: op({
      tag: "Auth",
      operationId: "resetPassword",
      auth: "public",
      summary: "Set a new password with a reset token",
      requestBody: body(obj({ token: str("resetToken from verify-code"), password: str(undefined, { minLength: 8 }), confirmPassword: str("Defaults to password") }, ["token", "password"])),
      responses: { "200": OK, "400": err("Bad JSON, weak/mismatched password, or invalid/expired session") },
    }),
  },
  "/api/auth/change-password": {
    post: op({
      tag: "Auth",
      operationId: "changePassword",
      auth: "session",
      summary: "Change own password",
      description: "Clears `mustChangePassword`. Handler itself also checks the session (401).",
      requestBody: body(obj({ currentPassword: str(), password: str(undefined, { minLength: 8 }), confirmPassword: str("Defaults to password") }, ["currentPassword", "password"])),
      responses: {
        "200": OK,
        "400": err("Bad JSON, weak/mismatched password, no password on account, wrong current password, or same as current"),
      },
    }),
  },

  /* ---------------- User ---------------- */
  "/api/user/profile": {
    get: op({
      tag: "User",
      operationId: "getProfile",
      auth: "session",
      summary: "Own profile with streak, badges and study totals",
      responses: {
        "200": json(
          obj({
            user: obj({
              id: str(),
              name: str(),
              email: str(),
              phone: { type: ["string", "null"] },
              image: { type: ["string", "null"] },
              role: str(),
              status: ref("Status"),
              permissions: ref("Permissions"),
              createdAt: str(undefined, { format: "date-time" }),
              streak: ref("Streak"),
              badges: arr(ref("Badge")),
              totalChaptersDone: int(),
              totalHoursStudied: str("Decimal string, e.g. `1.5`"),
            }),
          })
        ),
        "500": err("Failed to fetch profile"),
      },
    }),
    patch: op({
      tag: "User",
      operationId: "updateProfile",
      auth: "session",
      summary: "Update own name / phone / avatar URL",
      requestBody: body(obj({ name: str("Trimmed, max 80; ignored if empty"), phone: str("Empty string removes it; must be unique"), image: str("URL, max 500") })),
      responses: {
        "200": json(obj({ user: obj({ id: str(), name: str(), email: str(), phone: { type: ["string", "null"] }, image: { type: ["string", "null"] } }) })),
        "400": err("Invalid or already-used phone number"),
        "500": err("Failed to update profile"),
      },
    }),
  },
  "/api/user/dashboard": {
    get: op({
      tag: "User",
      operationId: "getDashboard",
      auth: "session",
      summary: "Dashboard data: user summary + trails with progress",
      responses: {
        "200": json(
          obj({
            user: obj({ id: str(), name: str(), email: str(), streak: ref("Streak"), badgesCount: int() }),
            activeTrails: arr({
              allOf: [ref("Trail"), obj({ chapters: arr(ref("Chapter")), completedCount: int(), progressPercent: num(), nextChapter: { anyOf: [ref("Chapter"), { type: "null" }] } })],
            }),
            continueTrail: anyObj("First in-progress trail, else the first trail"),
          })
        ),
        "404": err("User not found"),
        "500": err("Failed to load dashboard"),
      },
    }),
  },
  "/api/me/prefs": {
    get: op({
      tag: "Settings",
      operationId: "getPrefs",
      auth: "session",
      summary: "Own preferences + global site features",
      description: "Also bumps `lastActiveAt`.",
      responses: {
        "200": json(
          obj({
            prefs: anyObj("`{ theme, ...User.prefs }` (resume points, recents, pins, reader settings…)"),
            features: ref("SiteFeatures"),
            profile: {
              anyOf: [obj({ name: str(), email: str(), image: { type: ["string", "null"] }, role: str(), createdAt: str(undefined, { format: "date-time" }) }), { type: "null" }],
            },
          })
        ),
      },
    }),
    post: op({
      tag: "Settings",
      operationId: "savePrefs",
      auth: "session",
      summary: "Merge into own preferences",
      requestBody: body(obj({ prefs: anyObj("Partial prefs, merged with mergePrefs()"), theme: str() })),
      responses: { "200": json(obj({ prefs: anyObj() })), "404": err("Not found") },
    }),
  },
  "/api/settings": {
    get: op({
      tag: "Settings",
      operationId: "getLegacySettings",
      auth: "session",
      summary: "Legacy settings (not used by the UI)",
      responses: {
        "200": json(obj({ theme: str(undefined, { default: "daylight" }), featureToggles: anyObj(), pulseCheck: anyObj() })),
        "404": err("User not found"),
        "500": err("Failed to load settings"),
      },
    }),
    post: op({
      tag: "Settings",
      operationId: "postLegacySettings",
      auth: "session",
      summary: "Legacy settings update / export / reset (not used by the UI)",
      description:
        "`action: \"export\"` returns all of the user's data; `action: \"reset_progress\"` deletes progress, notes, margin notes and showcase items and resets the streak; otherwise updates theme/featureToggles/pulseCheck.",
      requestBody: body(obj({ action: str(undefined, { enum: ["export", "reset_progress"] }), theme: str(), featureToggles: anyObj(), pulseCheck: anyObj() })),
      responses: {
        "200": json({
          oneOf: [obj({ exportData: anyObj() }), obj({ message: str() }), obj({ message: str(), user: anyObj("Full User row") })],
        }),
        "500": err("Failed to update settings"),
      },
    }),
  },

  /* ---------------- Trails ---------------- */
  "/api/trails": {
    get: op({
      tag: "Trails",
      operationId: "listTrails",
      auth: "session",
      summary: "All Prisma trails with own progress",
      responses: { "200": json(obj({ trails: arr(ref("TrailWithProgress")) })), "500": err("Failed to load trails") },
    }),
  },
  "/api/trails/{slug}": {
    get: op({
      tag: "Trails",
      operationId: "getTrail",
      auth: "session",
      summary: "One trail with chapter completion",
      parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
      responses: {
        "200": json(
          obj({
            trail: { allOf: [ref("Trail"), obj({ chapters: arr({ allOf: [ref("Chapter"), obj({ isCompleted: bool() })] }), completedCount: int(), progressPercent: num() })] },
          })
        ),
        "404": err("Trail not found"),
        "500": err("Failed to load trail detail"),
      },
    }),
  },
  "/api/progress/toggle": {
    post: op({
      tag: "Trails",
      operationId: "toggleProgress",
      auth: "session",
      summary: "Toggle a trail chapter complete/incomplete",
      description: "Completing bumps the streak (once per day) and may award the first-chapter badge.",
      requestBody: body(obj({ chapterId: str() }, ["chapterId"])),
      responses: {
        "200": json(obj({ isCompleted: bool(), chapterId: str(), trailProgressPercent: num() })),
        "400": err("chapterId missing"),
        "500": err("Failed to update progress"),
      },
    }),
  },
  "/api/certificates/generate": {
    post: op({
      tag: "Trails",
      operationId: "generateCertificate",
      auth: "session",
      summary: "Issue (or fetch existing) trail certificate",
      forbidden: "the trail is not 100% complete",
      requestBody: body(obj({ trailId: str() }, ["trailId"])),
      responses: {
        "200": json(
          obj({
            certificate: obj({ id: str(), userId: str(), trailId: str(), certificateCode: str(undefined, { example: "HEARTH-CERT-2026-1A2B3C4D" }), user: anyObj(), trail: ref("Trail") }, [], {
              additionalProperties: true,
            }),
          })
        ),
        "400": err("trailId is required"),
        "404": err("Trail not found"),
        "500": err("Failed to issue certificate"),
      },
    }),
  },

  /* ---------------- Notes ---------------- */
  "/api/notes": {
    get: op({
      tag: "Notes",
      operationId: "listNotes",
      auth: "session",
      forbidden: ROOM_OFF.replace("Room", "Room `notes`"),
      summary: "Own notes (newest first)",
      responses: { "200": json(obj({ notes: arr(ref("Note")) })), "500": err("Failed to fetch notes") },
    }),
    post: op({
      tag: "Notes",
      operationId: "createNote",
      auth: "session",
      forbidden: ROOM_OFF.replace("Room", "Room `notes`"),
      summary: "Create a note",
      description: "First note awards the `first_note` badge.",
      requestBody: body(obj({ title: str(), body: str(), trailId: str("Optional Prisma trail id") }, ["title", "body"])),
      responses: { "201": json(obj({ note: ref("Note") }), "Created"), "400": err("Title and body content are required"), "500": err("Failed to save note") },
    }),
    delete: op({
      tag: "Notes",
      operationId: "deleteNote",
      auth: "session",
      forbidden: ROOM_OFF.replace("Room", "Room `notes`"),
      summary: "Delete own note",
      parameters: [query("id", "Note id", true)],
      responses: { "200": json(obj({ message: str() })), "400": err("Note ID is required"), "404": err("Note not found"), "500": err("Failed to delete note") },
    }),
  },
  "/api/chapters/feedback": {
    post: op({
      tag: "Manuals",
      operationId: "chapterFeedback",
      auth: "session",
      summary: "Rate a chapter (upsert per user + chapter)",
      requestBody: body(obj({ chapterId: str(), rating: int("Defaults to 5"), comment: str() }, ["chapterId"])),
      responses: {
        "200": json(obj({ feedback: obj({ id: str(), userId: str(), chapterId: str(), rating: int(), comment: { type: ["string", "null"] } }, [], { additionalProperties: true }) })),
        "400": err("Missing required fields"),
        "500": err("Failed to save chapter feedback"),
      },
    }),
  },
  "/api/chapters/margin-notes": {
    get: op({
      tag: "Manuals",
      operationId: "listMarginNotes",
      auth: "session",
      summary: "Own margin notes for a chapter",
      parameters: [query("chapterId", "Chapter id (returns [] when missing)")],
      responses: {
        "200": json(obj({ marginNotes: arr(obj({ id: str(), userId: str(), chapterId: str(), text: str(), createdAt: str(undefined, { format: "date-time" }) })) })),
        "500": err("Failed to fetch margin notes"),
      },
    }),
    post: op({
      tag: "Manuals",
      operationId: "createMarginNote",
      auth: "session",
      summary: "Add a margin note",
      requestBody: body(obj({ chapterId: str(), text: str() }, ["chapterId", "text"])),
      responses: {
        "201": json(obj({ marginNote: obj({ id: str(), userId: str(), chapterId: str(), text: str() }, [], { additionalProperties: true }) }), "Created"),
        "400": err("Missing required fields"),
        "500": err("Failed to save margin note"),
      },
    }),
  },

  /* ---------------- Manuals ---------------- */
  "/api/manuals/generate": {
    post: op({
      tag: "Manuals",
      operationId: "generateManual",
      auth: "session",
      forbidden: "user lacks permission `canUseAI`",
      summary: "AI: convert raw notes into a structured manual",
      requestBody: body(obj({ notes: str(), title: str("Optional forced title") }, ["notes"])),
      responses: {
        "200": json({ oneOf: [obj({ markdown: str(), usedAI: bool() }), obj({ fallback: { type: "boolean", const: true } }, [], { description: "AI not configured — client builds locally" })] }),
        "400": err("Bad JSON or no notes"),
      },
    }),
  },
  "/api/manuals/chapter": {
    post: op({
      tag: "Manuals",
      operationId: "saveManualChapter",
      auth: "session",
      forbidden: "not the admin (official manual files are admin-only); or slug is not a builtin disk manual",
      summary: "Write one builtin chapter file to disk",
      description: "Writes `src/app/manuals/types/{slug}/{sourceFile}`. Dev-only in practice (needs a writable filesystem).",
      requestBody: body(obj({ slug: str(), sourceFile: str("`part-N/chapter-M.ts`", { pattern: "^part-\\d+/chapter-\\d+\\.ts$" }), chapter: anyObj("ChapterRecord; `id` required") }, ["slug", "sourceFile", "chapter"])),
      responses: {
        "200": json(obj({ ok: bool(), path: str() })),
        "400": err("Invalid JSON, missing fields, invalid sourceFile, or path escape"),
      },
    }),
  },

  "/api/manuals": {
    get: op({
      tag: "Manuals",
      operationId: "listManuals",
      auth: "session",
      summary: "Saved manuals you can see",
      description: "Shared (official) manuals + your own private ones. Admin with `?scope=all` also gets everyone's private manuals. First call per user also migrates their old ManualContent manuals (see /api/admin/manuals/migrate). Rules: `src/lib/manualAccess.ts`.",
      parameters: [query("scope", "`all` = include other users' private manuals (admin only; ignored otherwise)", false, { type: "string", enum: ["all"] })],
      responses: { "200": json(obj({ manuals: arr(MANUAL_DTO), canEditShared: bool("You are the admin"), canCreatePrivate: bool() })) },
    }),
    post: op({
      tag: "Manuals",
      operationId: "createManual",
      auth: "session",
      forbidden: "SHARED by a non-admin; PRIVATE without the Create permission",
      summary: "Create a manual (owner = you, from the session)",
      description: "Owner and source are never taken from the body. The slug may get a `-2` suffix when taken. `legacy: true` (old browser-only manual upload) returns your existing manual with the same slug instead of creating a copy.",
      requestBody: body(obj({ data: anyObj("ManualItem: title + chapters (unique chapter ids)"), visibility: str("Default PRIVATE", { enum: ["SHARED", "PRIVATE"] }), slug: str("Wanted slug"), legacy: bool() }, ["data"])),
      responses: { "201": json(obj({ manual: MANUAL_DTO })), "200": json(obj({ manual: MANUAL_DTO, existed: bool() }), "legacy upload: already in your account"), "400": err("Missing title/chapters, duplicate chapter ids, bad visibility"), "403": err("Not allowed") },
    }),
  },

  "/api/manuals/{slug}": {
    get: op({
      tag: "Manuals",
      operationId: "getManual",
      auth: "session",
      summary: "One saved manual",
      parameters: [{ name: "slug", in: "path", required: true, schema: str() }],
      responses: { "200": json(obj({ manual: MANUAL_DTO })), "404": err("Not found, or a private manual that is not yours") },
    }),
    put: op({
      tag: "Manuals",
      operationId: "saveManual",
      auth: "session",
      forbidden: "official manual and you are not the admin; private manual of someone else (404); no Edit permission",
      summary: "Save a manual (versioned)",
      description: "`baseVersion` must equal the stored version (0 = official edits for a built-in manual that has none yet). Otherwise 409 with the newer copy — old browser data can't overwrite newer data. Ownership/visibility fields in `data` are ignored.",
      parameters: [{ name: "slug", in: "path", required: true, schema: str() }],
      requestBody: body(obj({ baseVersion: int(), data: anyObj("Whole manual (USER) or official edits (BUILTIN)") }, ["baseVersion", "data"])),
      responses: { "200": json(obj({ manual: MANUAL_DTO })), "400": err("Missing baseVersion, bad data, duplicate chapter ids"), "404": err("Not found / not visible"), "409": json(obj({ error: str(), manual: MANUAL_DTO }), "Stale version") },
    }),
    delete: op({
      tag: "Manuals",
      operationId: "deleteManual",
      auth: "session",
      forbidden: "official manual and you are not the admin; no Delete permission on your own manual",
      summary: "Delete a manual (built-in: removes only the admin's official edits)",
      parameters: [{ name: "slug", in: "path", required: true, schema: str() }],
      responses: { "200": OK, "404": err("Not found / not visible") },
    }),
  },

  "/api/admin/manuals/migrate": {
    get: op({
      tag: "Admin",
      operationId: "manualMigrationDryRun",
      auth: "admin",
      summary: "Dry run: what the manual migration would do (writes nothing)",
      description: "Per user: user-created manuals → PRIVATE (owner = that user), admin's built-in edits → official SHARED edits, learners' built-in edits → left alone. Never deletes or overwrites; old ManualContent rows are kept.",
      responses: { "200": json(anyObj("{ dryRun, reports[], manualsInDatabase[] }")) },
    }),
    post: op({
      tag: "Admin",
      operationId: "manualMigrationRun",
      auth: "admin",
      summary: "Run the manual migration for every user (idempotent)",
      responses: { "200": json(anyObj("{ dryRun: false, reports[], manualsInDatabase[] }")) },
    }),
  },

  "/api/manuals/content": {
    get: op({
      tag: "Manuals",
      operationId: "getManualContent",
      auth: "session",
      summary: "The signed-in user's manual preferences (and old saved data)",
      description: "Writable keys: `hearth_hidden_manual_slugs`, `hearth_manual_categories`. Old keys `hearth_user_manuals_v1` / `hearth_manual_custom_data_<id>` are returned read-only for the migration; manuals are saved through /api/manuals now. Keys: `src/lib/manualContent.ts`.",
      responses: { "200": json(obj({ items: anyObj("Map of key → JSON string") })) },
    }),
    put: op({
      tag: "Manuals",
      operationId: "saveManualContent",
      auth: "session",
      forbidden: "user has none of canCreate / canEdit / canDelete / canMerge / canReorder",
      summary: "Save one manual preference key",
      requestBody: body(obj({ key: str("A writable key listed on GET"), value: str("JSON string, max 2 MB") }, ["key", "value"])),
      responses: {
        "200": OK,
        "400": err("Unknown key, value not a string, or value not JSON"),
        "410": err("Old manual key — manuals are saved through /api/manuals"),
        "413": err("Value over 2 MB, or more than 300 keys for this user"),
      },
    }),
    delete: op({
      tag: "Manuals",
      operationId: "deleteManualContent",
      auth: "session",
      forbidden: "user has none of the content permissions",
      summary: "Delete one manual storage key",
      parameters: [{ name: "key", in: "query", required: true, schema: str() }],
      responses: { "200": OK, "400": err("Unknown key") },
    }),
  },

  /* ---------------- Highlights ---------------- */
  "/api/highlights": {
    get: op({
      tag: "Highlights",
      operationId: "listHighlights",
      auth: "session",
      summary: "Own manual highlights",
      parameters: [
        query("chapterId", "Single chapter id"),
        query("chapterIds", "Comma-separated chapter ids"),
        query("due", "`1` = only review-later highlights whose reviewAt has passed", false, { type: "string", enum: ["1"] }),
      ],
      responses: { "200": json(obj({ highlights: arr(ref("ManualHighlight")) }), "OK (errors also return `{ highlights: [] }`)") },
    }),
    post: op({
      tag: "Highlights",
      operationId: "saveHighlight",
      auth: "session",
      summary: "Create or update a highlight (upsert by client id)",
      description: "`reviewLater: true` schedules review 24h later; `false` clears it. Invalid tabType/color fall back to `fullContent`/`yellow`.",
      requestBody: body(
        obj(
          {
            id: str("Client-generated; auto `hl-…` when omitted"),
            chapterId: str(),
            text: str("Max 500 chars"),
            tabType: str(undefined, { enum: ["fullContent", "summary", "activities", "aiSummary"] }),
            color: str(undefined, { enum: ["yellow", "green", "pink", "blue"] }),
            start: int(),
            reviewLater: bool(),
          },
          ["chapterId", "text"]
        )
      ),
      responses: {
        "200": json(obj({ highlight: ref("ManualHighlight"), field: str(undefined, { enum: ["full", "summary", "activities", "aiSummary"] }) })),
        "400": err("chapterId and text are required"),
        "404": err("Highlight id belongs to another user"),
        "500": err("Failed to save highlight"),
      },
    }),
    delete: op({
      tag: "Highlights",
      operationId: "deleteHighlight",
      auth: "session",
      summary: "Delete own highlight",
      parameters: [query("id", "Highlight id", true)],
      responses: { "200": OK, "400": err("id required"), "500": err("Failed to delete highlight") },
    }),
  },

  /* ---------------- Showcase ---------------- */
  "/api/showcase": {
    get: op({
      tag: "Showcase",
      operationId: "listShowcase",
      auth: "session",
      summary: "Own showcase items, or the public wall",
      parameters: [query("scope", "`public` = all PUBLIC items + featured entries; otherwise own items", false, { type: "string", enum: ["public"] })],
      responses: { "200": json(obj({ items: arr(ref("ShowcaseItem")) })) },
    }),
    post: op({
      tag: "Showcase",
      operationId: "createShowcase",
      auth: "session",
      summary: "Create a showcase item",
      requestBody: body(
        obj(
          {
            title: str(),
            description: str(),
            category: str(undefined, { default: "General" }),
            visibility: str(undefined, { enum: ["PUBLIC", "PRIVATE"], default: "PRIVATE" }),
            thumbnail: str(),
            links: arr(ref("ShowcaseLink")),
            linkUrl: str("Legacy single link"),
            sortOrder: int("Defaults to current item count"),
          },
          ["title"]
        )
      ),
      responses: { "201": json(obj({ item: ref("ShowcaseItem") }), "Created"), "400": err("Title is required") },
    }),
    patch: op({
      tag: "Showcase",
      operationId: "updateShowcase",
      auth: "session",
      summary: "Update own showcase item",
      requestBody: body(
        obj(
          {
            id: str(),
            title: str(),
            description: str(),
            category: str(),
            visibility: str(undefined, { enum: ["PUBLIC", "PRIVATE"] }),
            thumbnail: str(),
            links: arr(ref("ShowcaseLink")),
            sortOrder: int(),
          },
          ["id"]
        )
      ),
      responses: { "200": json(obj({ item: ref("ShowcaseItem") })), "400": err("id is required"), "404": err("Not found") },
    }),
    delete: op({
      tag: "Showcase",
      operationId: "deleteShowcase",
      auth: "session",
      summary: "Delete own showcase item",
      parameters: [query("id", "Item id", true)],
      responses: { "200": OK, "400": err("id required") },
    }),
  },

  /* ---------------- AI ---------------- */
  "/api/ai/coach": {
    post: op({
      tag: "AI",
      operationId: "aiCoach",
      auth: "session",
      forbidden: AI_FORBIDDEN("aiCoach"),
      summary: "AI study coach",
      requestBody: body(
        obj(
          {
            mode: str(undefined, { enum: ["Explain", "ELI5", "Summarize", "Quiz", "Flashcards", "Study notes", "Next topic", "7-day plan"], default: "Explain" }),
            input: str("Topic or pasted notes"),
          },
          ["input"]
        )
      ),
      responses: {
        "200": json(obj({ text: str(), usedAI: bool(), mode: str() })),
        "400": err("Enter a topic or paste notes."),
        "503": err("AI is not configured (no OPENAI_API_KEY) or upstream error"),
      },
    }),
  },
  "/api/ai/cv": {
    post: op({
      tag: "AI",
      operationId: "aiCv",
      auth: "session",
      forbidden: AI_FORBIDDEN("aiCoach"),
      summary: "AI CV maker",
      description: "Requires `notes` or `basics.fullName`.",
      requestBody: body(obj({ template: str(undefined, { default: "Classic" }), notes: str(), basics: anyObj("Free-form; `fullName` used for validation") })),
      responses: {
        "200": json(obj({ text: str(), usedAI: bool(), template: str() })),
        "400": err("Add a name or paste experience notes."),
        "503": err("AI is not configured or upstream error"),
      },
    }),
  },
  "/api/ai/quiz": {
    post: op({
      tag: "AI",
      operationId: "aiQuiz",
      auth: "session",
      forbidden: AI_FORBIDDEN("aiCoach"),
      summary: "Chapter retention quiz",
      description: "Falls back to a local offline quiz (`usedAI: false, fallback: true`) when AI is unavailable.",
      requestBody: body(obj({ title: str(), content: str("Chapter text, truncated to 6000 chars") }, ["content"])),
      responses: {
        "200": json({ oneOf: [obj({ text: str(), usedAI: { const: true } }), obj({ text: str(), usedAI: { const: false }, fallback: { const: true }, hint: str() })] }),
        "400": err("Chapter content is required."),
      },
    }),
  },

  /* ---------------- Life Lab ---------------- */
  "/api/life-lab": {
    get: op({
      tag: "Life Lab",
      operationId: "listLifeLabAttempts",
      auth: "session",
      forbidden: AI_FORBIDDEN("lifeLab"),
      summary: "Own last 30 attempts",
      parameters: [query("arenaId", "Filter by arena")],
      responses: { "200": json(obj({ attempts: arr(ref("LifeLabAttempt")) })) },
    }),
    post: op({
      tag: "Life Lab",
      operationId: "lifeLabAction",
      auth: "session",
      forbidden: AI_FORBIDDEN("lifeLab"),
      summary: "Generate a scenario or evaluate an answer (STAR)",
      description: "`action: generate` (default) returns the AI JSON scenario (shape from arena prompt, at least `prompt`). `action: evaluate` scores the answer, stores a LifeLabAttempt and returns XP (5–100).",
      requestBody: body(
        obj({
          action: str(undefined, { enum: ["generate", "evaluate"], default: "generate" }),
          arenaId: str(undefined, { default: "interview" }),
          role: str("generate"),
          difficulty: str("generate"),
          focus: str("generate"),
          prompt: str("evaluate"),
          answer: str("evaluate — required"),
        })
      ),
      responses: {
        "200": json({
          oneOf: [
            obj({ prompt: str(), usedAI: bool() }, [], { additionalProperties: true, description: "generate" }),
            obj(
              {
                scores: obj({ situation: num(), task: num(), action: num(), result: num(), feedback: str() }),
                feedback: str(),
                xp: int(),
                attempt: ref("LifeLabAttempt"),
                usedAI: bool(),
              },
              [],
              { description: "evaluate" }
            ),
          ],
        }),
        "400": err("Write an answer first. / Unknown action"),
        "503": err("AI is not configured or upstream error"),
      },
    }),
  },

  /* ---------------- Admin ---------------- */
  "/api/admin/users": {
    get: op({
      tag: "Admin",
      operationId: "adminListUsers",
      auth: "admin",
      summary: "All users with activity + pending queue",
      responses: { "200": json(obj({ users: arr(ref("AdminUserDetail")), pending: arr(ref("AdminUserDetail")) })) },
    }),
    patch: op({
      tag: "Admin",
      operationId: "adminUpdateUsers",
      auth: "admin",
      summary: "Approve/reject users, set role and permissions (single or bulk)",
      description:
        "`role` applies a permission preset — USER: none; EDITOR: canCreate, canEdit, canMerge, canReorder; MANAGER: all six. Explicit `permissions` are applied on top. ADMIN is reserved for the single protected `admin` account and cannot be assigned; that account cannot be rejected or downgraded. Approve/reject sends a status email when mail is configured. Single id → `{ user }` (400 on error); multiple ids → `{ users: [{ user } | { error, id }] }`.",
      requestBody: body(
        obj({
          id: str(),
          ids: arr(str()),
          status: ref("Status"),
          role: str(undefined, { enum: ["USER", "EDITOR", "MANAGER"] }),
          permissions: obj(PERMISSION_PROPS, [], { description: "Partial; only boolean keys are applied" }),
        })
      ),
      responses: {
        "200": json({
          oneOf: [obj({ user: ref("AdminUser") }), obj({ users: arr({ oneOf: [obj({ user: ref("AdminUser") }), obj({ error: str(), id: str() })] }) })],
        }),
        "400": json(obj({ error: str(), id: str() }), "Bad JSON, no id, user not found, protected admin change, or self-reject"),
      },
    }),
  },
  "/api/admin/features": {
    get: op({
      tag: "Admin",
      operationId: "adminGetFeatures",
      auth: "admin",
      summary: "Global room flags",
      responses: { "200": json(obj({ features: ref("SiteFeatures") })) },
    }),
    post: op({
      tag: "Admin",
      operationId: "adminSetFeatures",
      auth: "admin",
      summary: "Update global room flags",
      description: "Body may be `{ features: {...} }` or the flags directly; unknown keys ignored; missing keys reset to default (true).",
      requestBody: body({ oneOf: [obj({ features: ref("SiteFeatures") }), ref("SiteFeatures")] }),
      responses: { "200": json(obj({ features: ref("SiteFeatures") })) },
    }),
  },
  "/api/openapi": {
    get: op({
      tag: "Admin",
      operationId: "getOpenApi",
      auth: "admin",
      summary: "This OpenAPI document",
      responses: { "200": json(anyObj("OpenAPI 3.1 document")) },
    }),
  },

  /* ---------------- Misc ---------------- */
  "/api/quote/daily": {
    get: op({
      tag: "Misc",
      operationId: "dailyQuote",
      auth: "session",
      summary: "Quote of the day",
      description: "ZenQuotes → DummyJSON → built-in fallback. Never errors.",
      responses: { "200": json(obj({ quote: str(), author: str(), source: str() })) },
    }),
  },
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Hearth Learn API",
    version: "1.0.0",
    description: [
      "Every route under `src/app/api/**`. Keep in sync with handlers (`src/lib/openapi.ts`).",
      "",
      "**Auth model**",
      "- All `/api/*` except `/api/auth/*` need a signed-in **ACTIVE** user. Middleware (`src/proxy.ts`) answers JSON **401** when signed out, **403** when the account is not ACTIVE, and **403** for non-admins on `/api/admin/*`.",
      "- Every signup starts PENDING; the single protected `admin` account approves users and assigns roles/permissions in `/admin`.",
      "- Data is always scoped to the signed-in user.",
      "",
      "**Trying requests here:** sign in to the app in this browser first — the session cookie is sent automatically (same origin).",
    ].join("\n"),
  },
  servers: [{ url: "/", description: "This deployment" }],
  tags: [
    { name: "Auth", description: "Sign-up, sign-in (next-auth) and password reset" },
    { name: "User", description: "Own profile and dashboard" },
    { name: "Trails", description: "Prisma trails, progress, certificates" },
    { name: "Notes", description: "Study notes (room flag `notes`)" },
    { name: "Manuals", description: "Manual reader feedback/margin notes, AI generation, chapter editor" },
    { name: "Highlights", description: "Manual highlights and review queue" },
    { name: "Showcase", description: "Showcase wall" },
    { name: "AI", description: "AI coach, CV, quiz (permission `canUseAI`, room `aiCoach`)" },
    { name: "Life Lab", description: "Life simulator (permission `canUseAI`, room `lifeLab`)" },
    { name: "Admin", description: "Admin-only user approval, permissions, site features" },
    { name: "Settings", description: "Preferences and legacy settings" },
    { name: "Misc", description: "Other" },
  ],
  security: [{ sessionCookie: [] }],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "next-auth.session-token",
        description: "next-auth JWT session cookie. On HTTPS deployments the name is `__Secure-next-auth.session-token`.",
      },
    },
    schemas,
  },
  paths,
} as const;
