// "How to Start a Group Habit Challenge With Friends" — the second guide.
// It shares the accountability guide's document renderer verbatim: the same
// header, footer, type, palette and section components; only the copy
// differs, coming from this route's own content
// (content/guide-start-a-group-habit-challenge.json, picked by contentKey).
// The one addition is a related-pages line pointing readers who want to know
// what recently changed on the tracker to the updates page.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { GuideDocBody } from "./GuideHabitAccountabilityPage";
import type { LegalContent } from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function GuideStartGroupHabitChallengePage({ route, content }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <GuideDocBody doc={content as unknown as LegalContent} closingId="start-your-challenge" />
      <SiteFooter config={siteConfig} />
    </>
  );
}
