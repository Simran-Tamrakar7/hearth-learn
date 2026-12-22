import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { authSecret } from "@/lib/authSecret";

const PUBLIC_PREFIXES = ["/login", "/api/auth"];

/** Old auth URLs → nested under /login */
const AUTH_LEGACY: Record<string, string> = {
  "/signup": "/login/signup",
  "/forgot-password": "/login/forgot-password",
  "/reset-password": "/login/reset-password",
};

function isPublic(pathname: string) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const legacy = AUTH_LEGACY[pathname];
  if (legacy) {
    const url = request.nextUrl.clone();
    url.pathname = legacy;
    return NextResponse.redirect(url);
  }

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    // ponytail: only real static files skip auth — never /api paths that happen to contain a dot.
    (!pathname.startsWith("/api/") && /\.[a-z0-9]{1,8}$/i.test(pathname))
  ) {
    return NextResponse.next();
  }

  const secret = authSecret();
  // ponytail: no secret in production → treat everyone as signed out (fail closed).
  const token = secret ? await getToken({ req: request, secret }).catch(() => null) : null;
  const isApi = pathname.startsWith("/api/");

  if (isPublic(pathname)) {
    const isSignInSurface =
      pathname === "/login" ||
      pathname === "/login/signup" ||
      pathname.startsWith("/login/forgot-password") ||
      pathname.startsWith("/login/reset-password");
    // Only an ACTIVE session skips the sign-in pages; others would bounce between /login and /dashboard.
    if (token?.status === "ACTIVE" && isSignInSurface && !request.nextUrl.searchParams.get("pending")) {
      if (pathname === "/login" && request.nextUrl.searchParams.get("reset")) {
        return NextResponse.next();
      }
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (!token) {
    if (isApi) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  if (token.status !== "ACTIVE") {
    const missing = token.status === "MISSING"; // user row no longer exists — see the jwt callback in lib/auth.ts
    if (isApi && missing) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    if (isApi) return NextResponse.json({ error: "Account is not active." }, { status: 403 });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set(missing ? "expired" : token.status === "REJECTED" ? "rejected" : "pending", "1");
    return NextResponse.redirect(url);
  }

  const adminOnly =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/api-docs") ||
    pathname === "/api/openapi";
  if (adminOnly && token.role !== "ADMIN") {
    if (isApi) return NextResponse.json({ error: "Admins only." }, { status: 403 });
    return NextResponse.redirect(new URL("/dashboard?unauthorized=1", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
