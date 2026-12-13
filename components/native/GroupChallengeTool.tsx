"use client";

// The home tool: create-group-challenge. Three inputs and one optional field,
// one primary action; the invite card — join code and link — lands under them
// in the same frame. Server-run: POST /api/groups creates the group, its first
// cycle and the visitor's claim identity in one call; 402/limit answers are
// the free-plan limit and say so beside the button that met it. Every word a
// visitor sees comes from lib/ui-strings by key, passed in as props — a
// client component never imports lib/site-config.

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Fields, Field, PrimaryAction } from "@/components/Layout";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type Created = {
  name: string;
  joinCode: string;
  inviteLink: string;
  cycleLabel: string;
  day: number | null;
  daysTotal: number | null;
  tokenIssued: boolean;
};

const TOKEN_KEY = "ght_token";

export function GroupChallengeTool({ strings }: { strings: UiStrings }) {
  const [name, setName] = useState("Morning run club");
  const [cycle, setCycle] = useState("month");
  const [rules, setRules] = useState("Run 3 times a week");
  const [stakes, setStakes] = useState("Loser buys everyone coffee");
  const [state, setState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [errorCode, setErrorCode] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const nameOk = name.trim().length > 0;
  const rulesOk = rules.trim().length > 0;
  const ready = nameOk && rulesOk;
  const dataState = state;

  const cycleLabel = (value: string) =>
    value === "week" ? strings.cycleWeek
    : value === "quarter" ? strings.cycleQuarter
    : value === "year" ? strings.cycleYear
    : strings.cycleMonth;

  function guard() {
    setState("error");
    setErrorCode(nameOk ? "rules_missing" : "name_missing");
    setCreated(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "working") return;
    if (!ready) { guard(); return; }
    setState("working");
    setErrorCode("");
    try {
      const stored = window.localStorage.getItem(TOKEN_KEY);
      const response = await fetch("/api/groups", {
        method: "POST",
        headers: { "content-type": "application/json", ...(stored ? { "x-member-token": stored } : {}) },
        body: JSON.stringify({ name: name.trim(), cycle_length: cycle, rules: rules.trim(), hidden_stakes: stakes.trim() || null }),
      });
      const body: Record<string, unknown> = await response.json().catch(() => ({}));
      if (response.status === 201 && body && body.join_code) {
        if (body.token) { try { window.localStorage.setItem(TOKEN_KEY, String(body.token)); } catch { /* storage off */ } }
        const length = String((body.cycle as Record<string, unknown> | undefined)?.cycle_length ?? cycle);
        const cycleData = (body.cycle ?? {}) as Record<string, unknown>;
        setCreated({
          name: String((body.group as Record<string, unknown> | undefined)?.name ?? name.trim()),
          joinCode: String(body.join_code),
          inviteLink: String(body.invite_link ?? `/groups/?join=${encodeURIComponent(String(body.join_code))}`),
          cycleLabel: cycleLabel(length),
          day: typeof cycleData.day === "number" ? cycleData.day : null,
          daysTotal: typeof cycleData.days_total === "number" ? cycleData.days_total : null,
          tokenIssued: Boolean(body.token),
        });
        setState("success");
      } else if (response.status === 402 || String(body.error ?? "").includes("limit")) {
        setErrorCode("plan_limit");
        setState("error");
      } else if (body.error === "invalid_name") {
        setErrorCode("invalid_name");
        setState("error");
      } else {
        setErrorCode("generic");
        setState("error");
      }
    } catch {
      setErrorCode("network");
      setState("error");
    }
  }

  function reset() {
    setCreated(null);
    setErrorCode("");
    setState("idle");
    setName("");
    setRules("");
    setStakes("");
  }

  async function copy(text: string, which: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFailed(false);
      setCopied(which);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopyFailed(true);
      setCopied(null);
    }
  }

  const errorLine =
    errorCode === "name_missing" || errorCode === "invalid_name" ? strings.errName
    : errorCode === "rules_missing" ? strings.errRules
    : errorCode === "network" ? strings.errNetwork
    : errorCode === "plan_limit" ? strings.limitFreeGroups
    : strings.errGeneric;

  const output = (
    <div className="ght-output" data-tool-output data-empty={!created && state !== "error" ? "" : undefined}>
      {state === "error" ? (
        <div className="ght-error" role="alert">
          <p className="ght-error-line">{errorLine}</p>
          {errorCode === "plan_limit" ? (
            <p className="ght-error-more">
              {strings.limitProGroups} <a href="/pricing/">{strings.seePricing}</a>
            </p>
          ) : null}
        </div>
      ) : null}
      {created ? (
        <div className="ght-card fade-in">
          <h2 className="ght-result-title">{strings.resultTitle}</h2>
          <p className="ght-result-lead">{strings.resultLead}</p>
          <p className="ght-card-name">{created.name}</p>
          <div className="ght-result-cell">
            <span className="ght-result-label">{strings.joinCodeLabel}</span>
            <span className="code-chip">{created.joinCode}</span>
            <button type="button" className="ss-secondary ss-copy" onClick={() => copy(created.joinCode, "code")}>
              {copied === "code" ? strings.copied : strings.copy}
            </button>
          </div>
          <div className="ght-result-cell">
            <span className="ght-result-label">{strings.inviteLinkLabel}</span>
            <span className="invite-link">{created.inviteLink}</span>
            <button
              type="button"
              className="ss-secondary ss-copy"
              onClick={() => copy(new URL(created.inviteLink, window.location.origin).toString(), "link")}
            >
              {copied === "link" ? strings.copied : strings.copy}
            </button>
          </div>
          <p className="ght-meta">
            <span className="pill pill-muted">{created.cycleLabel}</span>
            {created.day != null && created.daysTotal != null ? (
              <span className="pill pill-muted">{formatMessage(strings.dayXofY, { day: created.day, total: created.daysTotal })}</span>
            ) : null}
            {stakes.trim() ? <span className="pill pill-amber">{strings.sealBadge}</span> : null}
          </p>
          <div className="ght-card-actions">
            <a className="ss-primary" href={created.inviteLink}>{strings.openGroup}</a>
            <button type="button" className="ss-secondary" onClick={reset}>{strings.startAnother}</button>
          </div>
          {created.tokenIssued ? <p className="ght-smallprint">{strings.browserHolds}</p> : null}
          <p role="status" aria-live="polite" className="ght-status">
            {copied ? strings.copied : copyFailed ? strings.copyFailed : ""}
          </p>
        </div>
      ) : null}
    </div>
  );

  return (
    <section
      className="ss-tool ght-root"
      id="ght-frame"
      aria-label={strings.toolLabel}
      data-capability="create-group-challenge"
      data-operation="tool-spec"
      data-state={dataState}
      data-error={dataState === "error" ? errorCode : undefined}
    >
      <form className="ght-form" onSubmit={submit} noValidate>
        <Fields>
          <Field label={strings.groupName} htmlFor="ght-name">
            <input
              id="ght-name"
              data-tool-input="group-name"
              name="group-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              maxLength={80}
              placeholder={strings.groupNamePlaceholder}
              required
            />
          </Field>
          <Field label={strings.cycleLength} htmlFor="ght-cycle">
            <select
              id="ght-cycle"
              data-tool-input="cycle-length"
              name="cycle-length"
              value={cycle}
              onChange={(event) => setCycle(event.target.value)}
            >
              <option value="week">{strings.cycleWeek}</option>
              <option value="month">{strings.cycleMonth}</option>
              <option value="quarter">{strings.cycleQuarter}</option>
              <option value="year">{strings.cycleYear}</option>
            </select>
          </Field>
          <Field label={strings.rules} htmlFor="ght-rules">
            <input
              id="ght-rules"
              data-tool-input="group-rules"
              name="group-rules"
              type="text"
              value={rules}
              onChange={(event) => setRules(event.target.value)}
              autoComplete="off"
              maxLength={200}
              placeholder={strings.rulesPlaceholder}
              required
            />
          </Field>
          <Field label={strings.stakes} htmlFor="ght-stakes">
            <input
              id="ght-stakes"
              data-tool-input="hidden-stakes"
              name="hidden-stakes"
              type="text"
              value={stakes}
              onChange={(event) => setStakes(event.target.value)}
              autoComplete="off"
              maxLength={200}
              placeholder={strings.stakesPlaceholder}
            />
          </Field>
        </Fields>
        <p className="ght-hint">{strings.stakesHint}</p>
        <div className="capability-actions">
          <PrimaryAction
            type="submit"
            className="primary ght-create"
            data-jtbd-action="create-group"
            aria-disabled={ready ? undefined : "true"}
            aria-busy={state === "working" || undefined}
            hint={!ready ? (!nameOk ? strings.errName : strings.errRules) : undefined}
          >
            {state === "working" ? strings.creating : !nameOk ? strings.needGroupName : !rulesOk ? strings.needGroupRules : strings.create}
          </PrimaryAction>
        </div>
      </form>
      {output}
    </section>
  );
}
