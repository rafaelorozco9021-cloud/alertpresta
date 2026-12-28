import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, verifyToken } from "@/lib/auth";

const PUBLIC_PAGES = ["/login"];
const PUBLIC_APIS = ["/api/auth/login", "/api/notifications/reminders"];

function isPublicApi(pathname: string): boolean {
  return PUBLIC_APIS.some((p) => pathname === p);
}

function hasValidOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin) return true; // non-browser clients
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Recursos estáticos y de Next no pasan por la verificación.
  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt"
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(AUTH_COOKIE)?.value;
  const session = token ? await verifyToken(token) : null;

  if (PUBLIC_PAGES.includes(pathname) || isPublicApi(pathname)) {
    // Si ya hay sesión, /login redirige al panel.
    if (pathname === "/login" && session) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
    // CSRF: bloquear mutaciones cross-origin incluso en APIs públicas.
    if (pathname.startsWith("/api")) {
      const method = req.method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method) && !hasValidOrigin(req)) {
        return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
      }
    }
    return NextResponse.next();
  }

  if (session) {
    // Defensa CSRF básica para mutaciones API autenticadas por cookie.
    if (pathname.startsWith("/api")) {
      const method = req.method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method) && !hasValidOrigin(req)) {
        return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
      }
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api")) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.url);
  if (pathname !== "/") {
    loginUrl.searchParams.set("next", pathname);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
