// The pricing page: three tiers side by side with the monthly/annual toggle
// the kit renders in frame.css, a comparison table whose numbers are the
// site's own plan record, and one closing action back to the free tool.
//
// This version launches free first (lib/site-config.json has
// publicSalesAllowed: false and the /pricing/ route's required state is
// "checkout_unavailable_or_removed"), so no card renders a checkout control:
// paid plans carry one plain note that nothing is on sale today, and the
// free plan's action leads to the tool. The Team column of the comparison
// table is filled from the same file's own Team facts (20 groups, 100
// members, everything in Pro, member reports) — the copy's rows carry only
// the Free and Pro values.

import { Section, Faq, Plans, PlanCard, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { STRINGS_EN } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type PricingItem = { title: string; body: string };
type PricingRow = { cells?: string[]; recordKey?: string; observedAt?: string };
type PricingSection = {
  id: string;
  title?: string;
  body?: string;
  items?: PricingItem[];
  table?: { caption?: string; columns?: string[]; rows?: PricingRow[] };
};
type PricingContent = {
  h1?: string;
  heroText?: string;
  ctas?: Array<{ label: string; href: string; primary?: boolean }>;
  sections?: PricingSection[];
  faq?: Array<{ question: string; answer: string }>;
  schema?: unknown;
};

// The Team column, derived from the same approved file: the Team item states
// 20 active groups, 100 members per group, member-report export and a leader
// console; Team yearly states "everything in Pro yearly plus …", so full
// history, CSV export and reminders carry over; the section's lead states
// every paid plan unlocks all four cycle lengths.
const TEAM_COLUMN: Record<string, string> = {
  "active-groups": "20",
  "members-per-group": "100",
  "cycle-lengths": "Week to year",
  "archive-retention": "Full history",
  "csv-export": "✓",
  "email-reminders": "✓",
  "member-reports": "✓",
};

export default function PricingPage({ route, content }: NativeRouteProps) {
  const copy = content as unknown as PricingContent;
  const strings = STRINGS_EN;
  const byId = new Map((copy.sections ?? []).map((section) => [section.id, section]));
  const plans = byId.get("plans");
  const comparison = byId.get("comparison");
  const perPerson = byId.get("per-person");
  const cta = byId.get("cta");
  // Sections the page does not render specially (anything added after the
  // built-in plans, comparison, per-person and cta sections) render here in
  // content order, between the closing CTA and the FAQ.
  const extraSections = (copy.sections ?? []).filter(
    (section) => !["plans", "comparison", "per-person", "cta"].includes(section.id),
  );
  const rows = comparison?.table?.rows ?? [];
  const columns = comparison?.table?.columns ?? [];
  const observedAt = rows.map((row) => row.observedAt).find(Boolean);
  const observedDate = observedAt
    ? new Date(`${observedAt}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : undefined;

  const freeFeatures = [
    "1 active group",
    "10 members per group",
    "Week & month cycles",
    "Latest cycle kept in the archive",
    "Invite link & join code, daily check-in, full group board",
  ];
  const proFeatures = [
    "5 active groups",
    "25 members per group",
    "All four cycle lengths (week to year)",
    "Full archive history with CSV export",
    "Check-in reminder emails",
  ];
  const teamFeatures = [
    "20 active groups",
    "100 members per group",
    "Everything in Pro, plus:",
    "Per-member stats report export",
    "Leader console for member management",
  ];
  // The annual cards restate nothing the monthly cards or the terms line
  // already say: the billed amount and the saving sit once in the terms,
  // where the visitor decides, and the features carry facts the page does
  // not give anywhere else.
  const proYearlyFeatures = [
    "Everything in Pro: same groups, members and cycles",
    "One payment covers 12 months",
    "The first-month offer applies to monthly billing only",
  ];
  const teamYearlyFeatures = [
    "Everything in Team: same groups, members and reports",
    "Paid once at the start; nothing more due for a year",
    "No per-member fees — the price covers your whole roster",
  ];

  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <section className="ss-lines pricing-hero" aria-labelledby="pricing-title">
          <div className="ss-hero-head">
            <h1 id="pricing-title" className="text-display">{copy.h1 ?? "Pricing"}</h1>
          </div>
          {copy.heroText ? <p className="pricing-lede">{copy.heroText}</p> : null}
          <div className="pricing-hero-ctas">
            {(copy.ctas ?? []).map((ctaLink) => {
              const href = ctaLink.primary ? ctaLink.href : "#plans";
              return (
                <a
                  key={ctaLink.label}
                  className={ctaLink.primary ? "ss-primary" : "ss-secondary"}
                  href={href}
                >
                  {ctaLink.label}
                </a>
              );
            })}
          </div>
        </section>

        <Section id="plans" title={plans?.title} lead={plans ? inline(plans.body) : undefined}>
          <p className="ss-plan-note" role="note">{strings.planComingSoon}</p>
          <Plans periods={{ month: "Monthly billing", year: "Annual billing" }} defaultPeriod="month">
            <PlanCard
              name="Free"
              price="$0"
              features={freeFeatures}
              action={<a className="ss-secondary" href="/">{strings.planStartFree}</a>}
            />
            <PlanCard
              name="Pro"
              featured
              billing="month"
              price={
                <>
                  <s className="ss-plan-was">$7</s> $1
                </>
              }
              period="first month"
              terms="Then $7/mo"
              features={proFeatures}
            />
            <PlanCard
              name="Team"
              billing="month"
              price="$19"
              period="/mo"
              features={teamFeatures}
            />
            <PlanCard
              name="Pro yearly"
              featured
              billing="year"
              price="$5.83"
              period="/mo"
              terms="Billed $70 yearly — save 17% vs monthly"
              features={proYearlyFeatures}
            />
            <PlanCard
              name="Team yearly"
              billing="year"
              price="$15.83"
              period="/mo"
              terms="Billed $190 once a year"
              features={teamYearlyFeatures}
            />
          </Plans>
        </Section>

        {comparison ? (
          <Section id="comparison" title={comparison.title} lead={inline(comparison.body ?? "")}>
            <div className="ss-scroll">
              <table className="ss-table pricing-table">
                <thead>
                  <tr>
                    <th scope="col" aria-label="Feature" />
                    {columns.map((column) => (
                      <th key={column} scope="col">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const [label, free, pro] = row.cells ?? [];
                    return (
                      <tr key={row.recordKey ?? label}>
                        <th scope="row">{label}</th>
                        <td>{free}</td>
                        <td data-col="pro">{pro}</td>
                        <td data-col="team">{row.recordKey ? TEAM_COLUMN[row.recordKey] : undefined}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {observedDate ? (
              <p className="ss-table-note">
                Plan limits recorded <time dateTime={observedAt}>{observedDate}</time>.
              </p>
            ) : null}
          </Section>
        ) : null}

        {perPerson ? (
          <Section id="per-person" title={perPerson.title} lead={inline(perPerson.body ?? "")}>
            <div className="ss-scroll">
              <table className="ss-table pricing-table">
                <caption className="ss-table-note">{perPerson.table?.caption}</caption>
                <thead>
                  <tr>
                    {(perPerson.table?.columns ?? []).map((column) => (
                      <th key={column} scope="col">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(perPerson.table?.rows ?? []).map((row) => {
                    const cells = row.cells ?? [];
                    const [roster, ...rest] = cells;
                    return (
                      <tr key={roster}>
                        <th scope="row">{roster}</th>
                        {rest.map((cell) => (
                          <td key={cell}>{cell}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        ) : null}

        {cta ? (
          <Section id="cta" title={cta.title} lead={inline(cta.body ?? "")} band>
            <div className="pricing-closing">
              <a className="ss-primary" href="/">{strings.planStartFree}</a>
            </div>
          </Section>
        ) : null}

        {extraSections.map((section) => (
          <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body ?? "")}>
            <div>
              {(section.items ?? []).map((item) => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{inline(item.body)}</p>
                </div>
              ))}
            </div>
          </Section>
        ))}

        {copy.faq?.length ? <Section id="faq" title="Questions about billing"><Faq items={copy.faq} /></Section> : null}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
