import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Runs before every page request:
 *  1. Refreshes the Supabase session cookie.
 *  2. Gates the app: signed out -> /login, signed in without 2FA -> /login/mfa.
 * This is an optimistic check for routing only. Real data protection is RLS
 * (every table requires the user's own id AND an aal2 / two-factor session).
 */
const PUBLIC_PREFIXES = ["/login", "/auth", "/offline"];

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Email confirmation links can fall back to the Site URL root with ?code=.
  if (pathname === "/" && searchParams.has("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers ?? {})) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  // Do not put code between createServerClient and getClaims: it refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const isPublic = PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isMfaPage = pathname === "/login/mfa";

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  // API routes answer for themselves (401 JSON, not a login redirect).
  if (pathname.startsWith("/api/")) return response;

  if (!claims) {
    return isPublic && !isMfaPage ? response : redirectTo("/login");
  }

  const mfaDone = claims.aal === "aal2";
  if (!mfaDone) {
    return isMfaPage || pathname.startsWith("/auth") ? response : redirectTo("/login/mfa");
  }

  if (pathname === "/login" || isMfaPage) return redirectTo("/bridge");

  return response;
}

export const config = {
  matcher: [
    // Everything except static assets, PWA files and images.
    "/((?!_next/static|_next/image|icons/|sw\\.js|manifest\\.webmanifest|favicon\\.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt)$).*)",
  ],
};
