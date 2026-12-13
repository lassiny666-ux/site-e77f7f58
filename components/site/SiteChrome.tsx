// The site's chrome: the header and footer every page renders, in the site's
// own design. Words come from lib/ui-strings.ts by key; the links, the brand
// logo and the footer groups come from lib/site-config (config.nav,
// config.brandLogo, config.footerGroups), with aria-current marking the page
// you are on. This version launches free first (done-criteria: no sign-in and
// no checkout offered), so the header's right end is just the one header
// action, which jumps to the tool.

import { Header, Footer, Brand } from "@/components/Layout";
import { STRINGS_EN, formatMessage } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";

const strings = STRINGS_EN;
const config = siteConfig;

export function SiteHeader({ path }: { path?: string }) {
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

export function SiteFooter() {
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
