// Habit Accountability guide — a reading page in the site's document class:
// the same chrome, palette and type as every page, sections in the content
// array's order, the FAQ after them, and one closing action back to the tool.
// Same shape as the legal documents, with the guide's own FAQ heading.
//
// The document body is exported separately (GuideDocBody) so the other pages
// in this family (the start-a-challenge guide) render the very same sections
// and can add their own one-line related-pages link before the closing action.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Faq, Closing, inline } from "@/components/Layout";
import { STRINGS_EN } from "@/lib/ui-strings";
import { formatUpdated } from "@/lib/format-date";
import { siteConfig } from "@/lib/site-config";
import type { ReactNode } from "react";
import type { LegalContent, LegalTable } from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

const strings = STRINGS_EN;

/** A table shares a row with the prose whenever the table is compact (three rows or fewer, no long cell) and the prose beside it is at least a few lines tall — long prose beside a compact table fills the row; a one-line paragraph beside a table strands in a half-empty row, so there the table leads below the prose instead. Either way no section is left as a narrow column with an empty half beside it. */
function tableFitsAside(table: LegalTable, bodyLength = 0): boolean {
  return (
    table.rows.length <= 3 &&
    table.rows.every((row) => row.every((cell) => cell.length <= 60)) &&
    bodyLength >= 140
  );
}

export function GuideDocBody({ doc, related, closingId }: { doc: LegalContent; related?: ReactNode; closingId?: string }) {
  return (
    <main id="main">
      <div className="ss-container ght-doc-head">
        <h1 className="text-display">{doc.h1}</h1>
        {doc.heroText ? <p className="ght-doc-intro">{inline(doc.heroText)}</p> : null}
        {doc.lastUpdated ? (
          <p className="ght-updated">
            Last updated: <time dateTime={doc.lastUpdated}>{formatUpdated(doc.lastUpdated)}</time>
          </p>
        ) : null}
        {doc.ctas?.length ? (
          <p className="ght-doc-ctas">
            {doc.ctas.map((cta) => (
              <a key={cta.href} className="ss-quiet" href={cta.href}>
                {cta.label}
              </a>
            ))}
          </p>
        ) : null}
      </div>
      {(doc.sections ?? []).map((section, index) => {
        // A section's own table sits beside its prose only while it is compact
        // enough to share the row with it; a taller one beside a short
        // paragraph strands the prose above half an empty screen. There it
        // leads: prose full width first, the table below it. Either way the
        // table keeps its anchor for links that point at it.
        const table = section.table ? (
          <div className="ss-scroll">
            <table className="ss-table" id={section.tableId}>
              <thead>
                <tr>{section.table.head.map((cell) => <th key={cell}>{cell}</th>)}</tr>
              </thead>
              <tbody>
                {section.table.rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell) => <td key={cell}>{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null;
        const aside = section.table && tableFitsAside(section.table, section.body?.length ?? 0) ? table : undefined;
        return (
          <Section
            key={section.id ?? index}
            id={section.id}
            title={section.anchor ? <span id={section.anchor}>{section.title}</span> : section.title}
            aside={aside}
          >
            {section.body
              ? section.body.split("\n\n").map((chunk, chunkIndex) => (
                  <p key={chunkIndex}>{inline(chunk)}</p>
                ))
              : null}
            {table && !aside ? table : null}
            {section.items?.length ? (
              <ul className="ght-doc-list">
                {section.items.map((item) => (
                  <li key={item.title} id={(item as { id?: string }).id}>
                    <strong>{item.title}</strong>
                    <span>{inline(item.body ?? "")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
        );
      })}
      {doc.faq?.length ? (
        <Section id="faq" title={doc.faqTitle ?? strings.guideFaqTitle}>
          <Faq items={doc.faq} />
        </Section>
      ) : null}
      {doc.startFaq?.length ? (
        <Section id="start-faq" title={doc.startFaqTitle ?? "Questions before you start your challenge"}>
          <Faq items={doc.startFaq} />
        </Section>
      ) : null}
      {doc.rulesFaq?.length ? (
        <Section id="rules-faq" title={doc.rulesFaqTitle ?? "Group habit challenge rules and length"}>
          <Faq items={doc.rulesFaq} />
        </Section>
      ) : null}
      {related ? <p className="ght-doc-ctas">{related}</p> : null}
      {doc.pricingNote ? (
        <div className="ss-container">
          <p className="ght-doc-pricing">{inline(doc.pricingNote)}</p>
        </div>
      ) : null}
      <Closing
        id={closingId}
        title={doc.closingTitle ?? strings.closingTitle}
        line={doc.closingLine ?? strings.closingLine}
        action={
          <a className="ss-primary ght-closing-cta" href="/#tool">
            {strings.create}
          </a>
        }
      />
    </main>
  );
}

export default function GuideHabitAccountabilityPage({ route, content }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <GuideDocBody doc={content as unknown as LegalContent} />
      <SiteFooter config={siteConfig} />
    </>
  );
}
