// The contact page: the working form is the page's primary surface, visible
// at once — at desktop the form sits left and "what to write about" beside
// it, on a phone the form leads. The what-to-write items, the limits prose
// and the one way back to the tool are the page's approved copy, rendered in
// the copy's order.

import { Section, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { formatUpdated } from "@/lib/format-date";
import { STRINGS_EN } from "@/lib/ui-strings";
import { ContactForm } from "./ContactForm";
import type { NativeRouteProps } from "./registry";

type ContactItem = { title: string; body: string };
type ContactSection = { id: string; title?: string; body?: string; items?: ContactItem[] };
type ContactContent = {
  h1?: string;
  heroText?: string;
  lastUpdated?: string;
  ctas?: Array<{ label: string; href: string; primary?: boolean }>;
  sections?: ContactSection[];
  faq?: Array<{ question: string; answer: string }>;
  schema?: unknown;
};

export default function ContactPage({ route, content }: NativeRouteProps) {
  const copy = content as unknown as ContactContent;
  const strings = STRINGS_EN;
  const byId = new Map((copy.sections ?? []).map((section) => [section.id, section]));
  const whatToWrite = byId.get("what-to-write");
  const limits = byId.get("limits");

  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <section className="ss-lines contact-hero" aria-labelledby="contact-title">
          <div className="ss-hero-head">
            <h1 id="contact-title" className="text-display">{copy.h1 ?? "Contact"}</h1>
          </div>
          {copy.heroText ? <p className="ss-lead contact-lede">{copy.heroText}</p> : null}
          <div className="contact-hero-ctas">
            {(copy.ctas ?? []).map((cta) => (
              <a key={cta.label} className={cta.primary ? "ss-primary" : "ss-secondary"} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </div>
          {copy.lastUpdated ? (
            <p className="ght-updated">
              Last updated: <time dateTime={copy.lastUpdated}>{formatUpdated(copy.lastUpdated)}</time>
            </p>
          ) : null}
        </section>

        {whatToWrite ? (
          <Section
            id={whatToWrite.id}
            title={whatToWrite.title}
            lead={inline(whatToWrite.body ?? "")}
            aside={
              whatToWrite.items?.length ? (
                <ul className="contact-topics">
                  {whatToWrite.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      <p>{inline(item.body)}</p>
                    </li>
                  ))}
                </ul>
              ) : undefined
            }
          >
            <ContactForm strings={strings} />
          </Section>
        ) : null}

        {limits ? (
          <Section id={limits.id} title={limits.title}>
            {String(limits.body ?? "")
              .split(/\n{2,}/)
              .filter((text) => text.trim())
              .map((text, index) => (
                <p key={index}>{inline(text)}</p>
              ))}
          </Section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
