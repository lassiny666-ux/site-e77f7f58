import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";
import GroupsPage from "./GroupsPage";
import GuideHabitAccountabilityPage from "./GuideHabitAccountabilityPage";
// The second guide shares the accountability guide's document renderer: the
// same chrome, type, section components and closing action — only the copy
// differs (content/guide-start-a-group-habit-challenge.json).
import GuideStartGroupHabitChallengePage from "./GuideStartGroupHabitChallengePage";
import UpdatesPage from "./UpdatesPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
  "/groups/": GroupsPage,
  "/guide/habit-accountability/": GuideHabitAccountabilityPage,
  "/guide/start-a-group-habit-challenge/": GuideStartGroupHabitChallengePage,
  "/updates/": UpdatesPage,
};

