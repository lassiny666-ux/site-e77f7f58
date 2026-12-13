"use client";

// The site's chrome: the header and footer every page renders, in the site's
// own design. Words come from lib/ui-strings.ts by key. The links, the brand
// logo and the footer groups arrive through the `config` prop each page passes
// (config.nav, config.brandLogo, config.footerGroups) — this file never
// imports lib/site-config at runtime, so the client bundle carries none of it.
// aria-current marks the page you are on: usePathname by itself, or the
// page's own currentPath where it knows better. This version launches free
// first (done-criteria: no sign-in and no checkout offered), so the header's
// right end is just the one header action, which jumps to the tool.

import { usePathname } from "next/navigation";
import { Header, Footer, Brand } from "@/components/Layout";
import { STRINGS_EN, formatMessage } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

const strings = STRINGS_EN;

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname();
  const path = currentPath ?? pathname;
  const links = (config.nav ?? []).map((item) => (
    <a key={item.href} href={item.href} aria-current={item.href === path ? "page" : undefined}>
      {item.label}
    </a>
  ));
  return (
    <>
      <a className="ss-skip" href="#main">{strings.skipToContent}</a>
      <Header
        brand={<Brand logo={config.brandLogo} name={config.brandName} href="/" />}
        links={links}
        actions={<a className="ss-primary ss-header-cta" href="/#tool">{strings.headerCta}</a>}
        menuLabel={strings.menu}
      />
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <Footer
      smallprint={
        <>
          <p>{strings.footerNote}</p>
          <p>{formatMessage(strings.copyright, { year: new Date().getFullYear() })}</p>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <nav key={group.title} className="ss-footer-group" aria-label={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </Footer>
  );
}
