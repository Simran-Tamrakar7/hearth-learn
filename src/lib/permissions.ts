export const ADMIN_ROLE = "ADMIN";
export const STATUS_PENDING = "PENDING";
export const STATUS_ACTIVE = "ACTIVE";
export const STATUS_REJECTED = "REJECTED";
/** Session-only (never stored on User): the cookie's user no longer exists in the database. */
export const STATUS_MISSING = "MISSING";
export const SEED_ADMIN_EMAIL = "admin";

export const PERMISSION_KEYS = [
  "canCreate",
  "canEdit",
  "canDelete",
  "canMerge",
  "canReorder",
  "canUseAI",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type Permissions = Record<PermissionKey, boolean>;

export const VIEWER_PERMISSIONS: Permissions = {
  canCreate: false,
  canEdit: false,
  canDelete: false,
  canMerge: false,
  canReorder: false,
  canUseAI: false,
};

export const ADMIN_PERMISSIONS: Permissions = {
  canCreate: true,
  canEdit: true,
  canDelete: true,
  canMerge: true,
  canReorder: true,
  canUseAI: true,
};

/** Roles the admin can assign. ADMIN is reserved for the single protected `admin` account. */
export const ASSIGNABLE_ROLES = ["USER", "EDITOR", "MANAGER"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const ROLE_LABELS: Record<AssignableRole, string> = {
  USER: "Learner (read only)",
  EDITOR: "Editor (create, edit, merge, reorder)",
  MANAGER: "Manager (all content rights + AI)",
};

export const ROLE_PRESETS: Record<AssignableRole, Permissions> = {
  USER: { ...VIEWER_PERMISSIONS },
  EDITOR: { canCreate: true, canEdit: true, canDelete: false, canMerge: true, canReorder: true, canUseAI: false },
  MANAGER: { ...ADMIN_PERMISSIONS },
};

export function isAssignableRole(role: unknown): role is AssignableRole {
  return typeof role === "string" && (ASSIGNABLE_ROLES as readonly string[]).includes(role);
}

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  canCreate: "Create manuals",
  canEdit: "Edit manuals / parts / chapters",
  canDelete: "Delete manuals / parts / chapters",
  canMerge: "Merge parts",
  canReorder: "Reorder / move parts",
  canUseAI: "AI manual generation",
};

export function isAdminRole(role: string | null | undefined) {
  return role === ADMIN_ROLE;
}

export function isProtectedAdminEmail(email: string | null | undefined) {
  return String(email || "").trim().toLowerCase() === SEED_ADMIN_EMAIL;
}

/** There is exactly one admin: the protected `admin` account. ADMIN_EMAIL is no longer used. */
export function adminEmails() {
  return new Set([SEED_ADMIN_EMAIL]);
}

export function emailIsAdmin(email: string | null | undefined) {
  if (!email) return false;
  return adminEmails().has(email.trim().toLowerCase());
}

export function parsePermissions(raw: string | Permissions | null | undefined, role?: string | null): Permissions {
  if (isAdminRole(role)) return { ...ADMIN_PERMISSIONS };
  const base = { ...VIEWER_PERMISSIONS };
  if (!raw) return base;
  const obj = typeof raw === "string" ? safeJson(raw) : raw;
  if (!obj || typeof obj !== "object") return base;
  for (const key of PERMISSION_KEYS) {
    if (typeof (obj as Permissions)[key] === "boolean") base[key] = (obj as Permissions)[key];
  }
  return base;
}

function safeJson(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function stringifyPermissions(perms: Permissions) {
  return JSON.stringify(perms);
}

export function effectivePermissions(user: { role?: string | null; permissions?: string | Permissions | null }) {
  return parsePermissions(user.permissions, user.role);
}

export function hasPermission(
  user: { role?: string | null; permissions?: string | Permissions | null } | null | undefined,
  key: PermissionKey
) {
  if (!user) return false;
  return effectivePermissions(user)[key];
}

export function kebabItemsFor(user: { role?: string | null; permissions?: string | Permissions | null } | null) {
  const p = user ? effectivePermissions(user) : VIEWER_PERMISSIONS;
  return {
    edit: p.canEdit,
    delete: p.canDelete,
    merge: p.canMerge,
    reorder: p.canReorder,
    create: p.canCreate,
    ai: p.canUseAI,
    anyMutate: p.canEdit || p.canDelete || p.canMerge || p.canReorder || p.canCreate,
  };
}
