// Terms of Service — a legal document page in the site's system.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { LegalDoc, type LegalContent } from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function TermsPage({ route, content }: NativeRouteProps) {
  return (
    <>
      <SiteHeader path={route.path} />
      <LegalDoc content={content as unknown as LegalContent} />
      <SiteFooter />
    </>
  );
}
