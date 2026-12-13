import type { Metadata } from "next";

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

import { GroupsWorkspace } from "./GroupsWorkspace";

export const metadata: Metadata = {
  title: "My groups – Group Habit Tracker",
  description: "Your group wall: every member's plan side by side, today's check-in, and every archived round kept read-only.",
  robots: { index: false, follow: false },
};

export default function GroupsPage() {
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/groups/" />
      <main id="main" className="gw-page">
        <div className="ss-container gw-shell">
          <GroupsWorkspace strings={uiStringsFor()} />
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
