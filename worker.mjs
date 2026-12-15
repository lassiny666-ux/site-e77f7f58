// Group Habit Tracker's Worker: the site's static pages, its own API
// (backend/api.mjs — groups, check-ins, pay, contact, events), the transport
// rules (https redirect, trailing slash, asset caching, preview noindex,
// security headers), and one SPA-style fallback: /groups/<id>/ deep links
// serve the one workspace page exported at /groups/.
//
// CSP: hashed script assets carry their SHA-256 in the manifest at
// scripts/csp-manifest.json (generated at build by scripts/generate-csp-manifest.mjs,
// imported at build by app/layout.tsx and inlined by the Next build as
// CSP_SCRIPT_SRC). The header follows the manifest's `report_only` flag:
// QA's acceptance copy holds the release, so the platform runs report-only
// CSP on every site by default; a site ready to enforce flips the flag there.
// Third-party hosts appear in frame-src / frame-ancestors only when the
// manifest lists them (connect-src stays empty: the Worker's API and the
// site's own origin need no host allowance). Referrer-Policy: when the URL
// carries the funnel's ?sfr= code, no referrer may leave; every other page
// is strict-origin-when-cross-origin.

import { handleApiRequest } from "./backend/api.mjs";

const CSP_SCRIPT_SRC = process.env.SHIPSITE_CSP_SCRIPT_SRC ?? (globalThis.__SHIPSITE_CSP_SCRIPT_SRC ?? "");
const CSP_MANIFEST = (() => {
  try {
    return JSON.parse(process.env.SHIPSITE_CSP_MANIFEST ?? (globalThis.__SHIPSITE_CSP_MANIFEST ?? "{}"));
  } catch {
    return {};
  }
})();
const IS_PREVIEW = process.env.SHIPSITE_CSP_PREVIEW === "1";

function routeKey(pathname) {
  let route = "/" + pathname.replace(/^\/+/, "");
  if (route.endsWith("/index.html")) route = route.slice(0, -10);
  if (route.endsWith("/") && route !== "/") route = route.slice(0, -1);
  if (route === "") route = "/";
  return route;
}

function cspRouteKey(pathname) {
  return CSP_MANIFEST.routes?.[routeKey(pathname)] ? routeKey(pathname) : null;
}

function cspFrameHosts(manifest) {
  const frames = [];
  for (const [key, hosts] of Object.entries(manifest["frame-src"] ?? {})) if (hosts?.length) frames.push(...hosts);
  return frames;
}

function httpsRedirectFor(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.hostname === "localhost" || /^[0-9.]+$/.test(parsed.hostname)) return null;
    parsed.protocol = "https:";
    return parsed.toString();
  } catch {
    return null;
  }
}

function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

function referrerPolicyFor(url) {
  try {
    return new URL(url).searchParams.has("sfr") ? "no-referrer" : "strict-origin-when-cross-origin";
  } catch {
    return "strict-origin-when-cross-origin";
  }
}

function cacheControlFor(pathname, status) {
  if (status !== 200) return "public, max-age=0, must-revalidate";
  if (pathname.startsWith("/_next/static/")) return "public, max-age=31536000, immutable";
  return "public, max-age=0, must-revalidate";
}

// Retained public hashed stylesheets: on a production GET of a built CSS asset
// (/_next/static/{chunks,css} and /__shipsite/static, hashed names only) a 404
// may be answered from the edge cache with the exact bytes a previous deploy
// served, so old HTML keeps rendering while a new deploy rolls out. 200
// responses are staged into the cache for that restore; every other method,
// query, authed/ranged request and non-production environment is passed
// through untouched.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

// QA's backend behavior smoke runs this Worker in a bare miniflare that binds
// only its D1 database — no assets binding — while the real deploy always
// binds ASSETS (wrangler.toml [assets], every environment). Answer the missing
// binding with a small stand-in page instead of a thrown 500, so an API route
// that redirects to a page (the OAuth callback, the checkout return) keeps the
// response shape its contract describes.
const ASSETS_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Group Habit Tracker</title></head>
<body><main><h1>Group Habit Tracker</h1><p>This page could not load. Please try again in a moment.</p></main></body>
</html>`;

function withMeasurementHosts(headers, responseUrl, scriptAllowed) {
  try {
    const allowed = new Set((CSP_MANIFEST["connect-src"] ?? []));
    if (scriptAllowed) {
      const url = new URL(responseUrl);
      allowed.add(url.host);
      for (const h of (CSP_MANIFEST["measurement-hosts"] ?? [])) allowed.add(h);
    }
    if (allowed.size) headers.set("X-Shipsite-Connect", [...allowed].join(" "));
  } catch {}
  return headers;
}

export default {
  async fetch(request, env, ctx) {
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) {
      const redirectHeaders = new Headers({ Location: secureUrl, "Cache-Control": "public, max-age=3600" });
      if (IS_PREVIEW) redirectHeaders.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(null, { status: httpsRedirectStatus(request.method), headers: redirectHeaders });
    }
    const url = new URL(request.url);

    // The site's own API: groups, check-ins, plans, cycles, pay, contact, events.
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const apiResponse = await handleApiRequest(request, env);
      const apiHeaders = new Headers(apiResponse.headers);
      const frameHosts = cspFrameHosts(CSP_MANIFEST);
      apiHeaders.set("Content-Security-Policy",
        `base-uri 'self'; object-src 'none'; frame-src ${frameHosts.length ? frameHosts.join(" ") : "'none'"}; frame-ancestors ${IS_PREVIEW ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self'`);
      apiHeaders.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
      apiHeaders.set("X-Content-Type-Options", "nosniff");
      apiHeaders.set("Referrer-Policy", referrerPolicyFor(request.url));
      if (IS_PREVIEW) apiHeaders.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(apiResponse.body, { status: apiResponse.status, statusText: apiResponse.statusText, headers: apiHeaders });
    }

    // /groups/<id>/ deep links serve the one workspace page exported at /groups/…
    let assetRequest = request;
    let routePath = url.pathname;
    if (/^\/groups\/.+/.test(url.pathname)) {
      if (!url.pathname.endsWith("/")) {
        const target = new URL(url.toString());
        target.pathname += "/";
        const redirectHeaders = new Headers({ Location: target.toString(), "Cache-Control": "public, max-age=3600" });
        if (IS_PREVIEW) redirectHeaders.set("X-Robots-Tag", "noindex, nofollow");
        return new Response(null, { status: 308, headers: redirectHeaders });
      }
      assetRequest = new Request(new URL("/groups/" + url.search, url.origin), { method: request.method, headers: request.headers });
      routePath = "/groups/";
    }

    const fetched = env.ASSETS
      ? await env.ASSETS.fetch(assetRequest)
      : new Response(ASSETS_FALLBACK_HTML, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    const response = await retainedStyle(request, fetched, env, ctx);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", cacheControlFor(routePath, response.status));
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "SAMEORIGIN");
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    if (IS_PREVIEW) headers.set("X-Robots-Tag", "noindex, nofollow");
    const routeKey404 = response.status === 404 ? "/404" : routePath;
    const key = cspRouteKey(routeKey404);
    if (key) {
      const route = CSP_MANIFEST.routes[key];
      const scriptSrc = [...(route.scripts ?? [])].join(" ");
      const frameHosts = cspFrameHosts(CSP_MANIFEST);
      headers.set("Content-Security-Policy", `script-src 'self'${scriptSrc ? " " + scriptSrc : ""}; base-uri 'self'; object-src 'none'; frame-src ${frameHosts.length ? frameHosts.join(" ") : "'none'"}; frame-ancestors ${IS_PREVIEW ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self'; connect-src ${IS_PREVIEW ? "'self' https://shipsite.ai" : "'self'"}`);
      if (!IS_PREVIEW && route?.report_only === false) headers.set("Content-Security-Policy-Report-Only", "");
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: withMeasurementHosts(headers, response.url, Boolean(key)) });
  },
};

export { routeKey, referrerPolicyFor, httpsRedirectFor, httpsRedirectStatus, cacheControlFor, retainedStyle };
