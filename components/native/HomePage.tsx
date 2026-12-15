// The home page: the create-group tool first — one compact H1 line and the
// tool, nothing above it — then the approved sections in the copy's order:
// what the tool takes, how a cycle runs (beside a month of the check-in
// wall image), the questions, and one closing action back to the tool.

import { HeroTool, Section, Points, Faq, Closing, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { STRINGS_EN, type UiStrings } from "@/lib/ui-strings";
import { GroupChallengeTool } from "./GroupChallengeTool";
import type { NativeRouteProps } from "./registry";

type HomeItem = { title: string; body: string };
type HomeSection = { id: string; title?: string; body?: string; items?: HomeItem[]; steps?: HomeItem[] };
type HomeContent = {
  h1: string;
  lastUpdated?: string;
  heroText?: string;
  sections?: HomeSection[];
  faq?: Array<{ question: string; answer: string }>;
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

const UPDATED_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "2026-12-15" → "December 15, 2026", built by hand so server and client agree.
function formatUpdated(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return m && d ? `${UPDATED_MONTHS[m - 1]} ${d}, ${y}` : iso;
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
            return (
              <Section key={section.id} title={section.title} lead={inline(section.body)}>
                <Points
                  items={(section.items ?? []).map((item) => ({ title: item.title, text: item.body, key: item.title }))}
                />
              </Section>
            );
          }
          if (section.id === "how-it-works") {
            return (
              <Section key={section.id} id="how-it-works" title={section.title} lead={inline(section.body)} aside={<StreakFigure strings={strings} />}>
                <Points
                  ordered
                  items={(section.steps ?? []).map((step) => ({ title: step.title, text: step.body, key: step.title }))}
                />
              </Section>
            );
          }
          if (section.id === "faq") {
            return (
              <Section key={section.id} id="faq" title={section.title} lead={inline(section.body)}>
                <Faq items={home.faq ?? []} />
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
        {home.lastUpdated ? (
          <div className="ss-container">
            <p className="ght-updated">
              Last updated: <time dateTime={home.lastUpdated}>{formatUpdated(home.lastUpdated)}</time>
            </p>
          </div>
        ) : null}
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
