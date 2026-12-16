// Product updates — the changelog feature page. It shares the guide family's
// document renderer verbatim: the same header, footer, type, palette and
// section components; only the copy differs, coming from this route's own
// content (content/updates.json, picked by contentKey). The release log,
// what's next, the free-plan rule and the FAQ all render from the content
// document in its own order.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { GuideDocBody } from "./GuideHabitAccountabilityPage";
import type { LegalContent } from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function UpdatesPage({ route, content }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <GuideDocBody doc={content as unknown as LegalContent} />
      <SiteFooter config={siteConfig} />
    </>
  );
}
