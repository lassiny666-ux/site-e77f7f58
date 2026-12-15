// Habit Accountability guide — a reading page in the site's document class:
// the same chrome, palette and type as every page, sections in the content
// array's order, the FAQ after them, and one closing action back to the tool.
// Same shape as the legal documents, with the guide's own FAQ heading.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Faq, Closing, inline } from "@/components/Layout";
import { STRINGS_EN } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import type { LegalContent } from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

const strings = STRINGS_EN;

export default function GuideHabitAccountabilityPage({ route, content }: NativeRouteProps) {
  const doc = content as unknown as LegalContent;
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <div className="ss-container ght-doc-head">
          <h1>{doc.h1}</h1>
          {doc.heroText ? <p className="ght-doc-intro">{inline(doc.heroText)}</p> : null}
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
        {(doc.sections ?? []).map((section, index) => (
          <Section key={section.id ?? index} id={section.id} title={section.title}>
            {section.body ? inline(section.body) : null}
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
            {section.table ? (
              <table className="ss-table">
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
            ) : null}
          </Section>
        ))}
        {doc.faq?.length ? (
          <Section id="faq" title={doc.faqTitle ?? strings.guideFaqTitle}>
            <Faq items={doc.faq} />
          </Section>
        ) : null}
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
      <SiteFooter config={siteConfig} />
    </>
  );
}
