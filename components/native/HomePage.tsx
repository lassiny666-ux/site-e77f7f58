// The home page: the create-group tool first — one compact H1 line and the
// tool, nothing above it — then the approved sections in the copy's order:
// what the tool takes, how a cycle runs (with a month of the check-in wall
// spanning below the steps), the questions, and one closing action back to the tool.

import { HeroTool, Section, Points, Faq, Closing, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { formatUpdated } from "@/lib/format-date";
import { STRINGS_EN, type UiStrings } from "@/lib/ui-strings";
import { GroupChallengeTool } from "./GroupChallengeTool";
import type { NativeRouteProps } from "./registry";

type HomeItem = { title: string; body: string };
type HomeSection = { id: string; title?: string; body?: string; items?: HomeItem[]; steps?: HomeItem[]; table?: { columns: string[]; rows: Array<{ label: string; cells: string[] }> } };
type HomeContent = {
  h1: string;
  lastUpdated?: string;
  heroText?: string;
  sections?: HomeSection[];
  faq?: Array<{ question: string; answer: string }>;
  faqVariants?: Array<{ question: string; answer: string }>;
};

// A month of the wall as an illustration of the check-in loop: 7 days across,
// 4 weeks down, filled squares are days checked in, the amber ring is today.
// Rendered from the plan's how-it-works asset entry: /images/how-it-works-wall.png.
function StreakFigure({ strings }: { strings: UiStrings }) {
  return (
    <figure className="ght-figure">
      <img src="/images/how-it-works-wall.png" alt={strings.figureCaption} width={708} height={402} loading="lazy" />
      <figcaption>{strings.figureCaption}</figcaption>
    </figure>
  );
}

export default function HomePage({ route, content }: NativeRouteProps) {
  const strings: UiStrings = STRINGS_EN;
  const home = content as unknown as HomeContent;
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <HeroTool id="tool" title={home.h1} intro={inline(home.heroText)}>
          <GroupChallengeTool strings={strings} />
        </HeroTool>
        {(home.sections ?? []).map((section) => {
          if (section.id === "tool") {
            // The approved lead reached the page as one 70-word block; the
            // re-check asked for a scannable structure. It ships as segments
            // (blank-line separated in the copy): the first sentence pair
            // stays the section's lead, the rest become a short fact list
            // above the same three-things points. No fact changes or drops.
            const [leadLine = "", ...facts] = (section.body ?? "").split(/\n{2,}/);
            return (
              <Section key={section.id} title={section.title} lead={inline(leadLine)}>
                {facts.length ? (
                  <ul className="ght-lead-facts">
                    {facts.map((fact) => (
                      <li key={fact.slice(0, 32)}>{inline(fact)}</li>
                    ))}
                  </ul>
                ) : null}
                <Points
                  items={(section.items ?? []).map((item) => ({ title: item.title, text: item.body, key: item.title }))}
                />
              </Section>
            );
          }
          if (section.id === "how-it-works") {
            // The example month opens on demand (the layout kit's bare-details
            // content row) and lives inside this section, so no bare block
            // stands between sections and every gap stays on the shared token.
            const examples = (home.sections ?? []).find((entry) => entry.id === "examples");
            return (
              <Section key={section.id} id="how-it-works" title={section.title} lead={inline(section.body)}>
                <Points
                  ordered
                  items={(section.steps ?? []).map((step) => ({ title: step.title, text: step.body, key: step.title }))}
                />
                {/* The example month spans the section below the steps (not a
                    half-empty aside column beside them at desktop width). */}
                <StreakFigure strings={strings} />
                {examples ? (
                  <details>
                    <summary>{examples.title}</summary>
                    <p>{inline(examples.body)}</p>
                    <Points items={(examples.items ?? []).map((item) => ({ title: item.title, text: item.body, key: item.title }))} />
                  </details>
                ) : null}
              </Section>
            );
          }
          if (section.id === "vs-chat-sheet") {
            const table = section.table;
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
                <div className="ss-scroll">
                  <table className="ss-table">
                    <thead>
                      <tr>
                        <th scope="col" aria-label="What you need" />
                        {(table?.columns ?? []).map((column) => (
                          <th key={column} scope="col">{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(table?.rows ?? []).map((row) => (
                        <tr key={row.label}>
                          <th scope="row">{row.label}</th>
                          {row.cells.map((cell, index) => (
                            <td key={index}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            );
          }
          if (section.id === "examples") {
            // Rendered inside the "How a cycle runs" section above; a bare
            // block here added 66px of its own height between two sections.
            return null;
          }
          if (section.id === "faq") {
            return (
              <Section key={section.id} id="faq" title={section.title} lead={inline(section.body)} aside={<CycleFigure />}>
                <Faq items={home.faq ?? []} />
                {home.lastUpdated ? (
                  <p className="ght-updated">
                    Last updated: <time dateTime={home.lastUpdated}>{formatUpdated(home.lastUpdated)}</time>
                  </p>
                ) : null}
              </Section>
            );
          }
          if (section.id === "faq-variants") {
            return (
              <Section key={section.id} id="faq-variants" title={section.title} lead={inline(section.body)}>
                <Faq items={home.faqVariants ?? []} />
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
              {section.items ? (
                <Points items={section.items.map((item) => ({ title: item.title, text: item.body, key: item.title }))} />
              ) : null}
            </Section>
          );
        })}
        <Closing
          title={strings.closingTitle}
          line={strings.closingLine}
          action={<a className="ss-primary" href="#tool">{strings.create}</a>}
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}

/** One habit cycle as the product runs it, drawn in code: the landing point beside the FAQ. */
function CycleFigure() {
  const stages = [
    { label: "Day 1 — plans in, cycle opens", y: 34 },
    { label: "Each day — check in with a note", y: 94 },
    { label: "All cycle — stakes stay sealed", y: 154 },
    { label: "Cycle end — unlock, then archive", y: 214 },
  ];
  return (
    <figure className="cycle-figure">
      <svg
        viewBox="0 0 320 248"
        role="img"
        aria-label="One habit cycle: the group opens with everyone's plans, members check in each day, the stakes stay sealed until the cycle ends, then rewards unlock and the round archives."
      >
        <line className="cf-line" x1="24" y1="34" x2="24" y2="214" />
        {stages.map((stage) => (
          <g key={stage.label}>
            <circle className="cf-node" cx="24" cy={stage.y} r="9" />
            <circle className="cf-dot" cx="24" cy={stage.y} r="3.5" />
            <text className="cf-strong" x="44" y={stage.y + 4}>
              {stage.label}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
