// The four legal documents (privacy, terms, cookies, refund) are one document
// class in this site's design: a plain, readable page in the site's system —
// the same chrome, palette and type as every page, prose at the reading
// measure, sections in the content array's order (map, never by id), the FAQ
// after them, and one closing action back to the tool. The kit's reading
// Section carries the "On this page" rail once three or more of them exist.

import { Section, Faq, Closing, inline } from "@/components/Layout";
import { formatUpdated } from "@/lib/format-date";
import { STRINGS_EN } from "@/lib/ui-strings";
import type { ReactNode } from "react";

export type LegalItem = { title?: string; body?: string };
export type LegalTable = { head: string[]; rows: string[][] };
export type LegalSection = {
  id?: string;
  /** A second anchor the frozen copy or another page links to, rendered on the section's title. */
  anchor?: string;
  /** Render the section's list beside its prose instead of under it, when the section would otherwise leave the page's right half empty. */
  aside?: boolean;
  title?: string;
  body?: string;
  items?: LegalItem[];
  /** A small comparison table the section's prose refers to, rendered in the site's table class. */
  table?: LegalTable;
  /** The table's own anchor, when the plan or another page links to it. */
  tableId?: string;
};
export type LegalContent = {
  h1?: string;
  heroText?: string;
  ctas?: Array<{ label: string; href: string; primary?: boolean }>;
  sections?: LegalSection[];
  faqTitle?: string;
  faq?: Array<{ question: string; answer: string }>;
  /** A guide's short second FAQ at the very end, for readers one step from starting; answers carry in-text links. */
  startFaqTitle?: string;
  startFaq?: Array<{ question: string; answer: string }>;
  /** A guide's optional third FAQ at the end, for a topic its earlier FAQs only touch (rules, length); answers carry in-text links. */
  rulesFaqTitle?: string;
  rulesFaq?: Array<{ question: string; answer: string }>;
  /** A document's own closing action, replacing the shared closing strings when set. */
  closingTitle?: string;
  closingLine?: string;
  /** A guide's one closing paragraph with an in-text link to the pricing page. */
  pricingNote?: string;
  /** The document's last-updated date (ISO), shown under the intro and in its schema. */
  lastUpdated?: string;
  schema?: Record<string, unknown>;
};

const strings = STRINGS_EN;

export function LegalDoc({ content, related }: { content: LegalContent; related?: ReactNode }) {
  return (
    <>
      <main id="main" className="ght-doc">
        <div className="ss-container ght-doc-head">
          <h1 className="text-display">{content.h1}</h1>
          {content.heroText ? <p className="ght-doc-intro">{inline(content.heroText)}</p> : null}
          {content.lastUpdated ? (
            <p className="ght-updated">
              Last updated: <time dateTime={content.lastUpdated}>{formatUpdated(content.lastUpdated)}</time>
            </p>
          ) : null}
          {content.ctas?.length ? (
            <p className="ght-doc-ctas">
              {content.ctas.map((cta) => (
                <a key={cta.href} className="ss-quiet" href={cta.href}>
                  {cta.label}
                </a>
              ))}
            </p>
          ) : null}
        </div>
        {(content.sections ?? []).map((section, index) => (
          <Section
            key={section.id ?? index}
            id={section.id}
            title={section.anchor ? <span id={section.anchor}>{section.title}</span> : section.title}
            // A section whose prose carries links cannot sit as a plain reading
            // column: its list composes beside the prose instead, so the
            // section never leaves the page's right half empty.
            aside={(section.aside || section.body?.includes("](")) && section.items?.length
              ? (
                <ul className="ght-doc-list">
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      <span>{inline(item.body ?? "")}</span>
                    </li>
                  ))}
                </ul>
              )
              : undefined}
          >
            {section.body ? inline(section.body) : null}
            {(!(section.aside || section.body?.includes("]("))) && section.items?.length ? (
              <ul className="ght-doc-list">
                {section.items.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <span>{inline(item.body ?? "")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
        ))}
        {content.faq?.length ? (
          <Section id="faq" title={strings.legalFaqTitle}>
            <Faq items={content.faq} />
          </Section>
        ) : null}
        {related ? <p className="ght-doc-ctas">{related}</p> : null}
        <Closing
          title={strings.closingTitle}
          line={strings.closingLine}
          action={
            <a className="ss-primary ght-closing-cta" href="/#tool">
              {strings.create}
            </a>
          }
        />
      </main>
    </>
  );
}
