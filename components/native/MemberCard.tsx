"use client";

// One member's card on the group wall: their plan entries with the sealed
// stakes, the check-in wall for the round, and — on your own card only —
// today's check-in and the plan editor. Words come from lib/ui-strings as
// props; the example plan is sample data, labeled as such in the UI.

import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import type { Cycle, Member, Plan } from "./ght-types";

export function cycleLabelOf(strings: UiStrings, length: string): string {
  if (length === "week") return strings.cycleWeek;
  if (length === "quarter") return strings.cycleQuarter;
  if (length === "year") return strings.cycleYear;
  return strings.cycleMonth;
}

export function CheckWall({ started, dates, total, day, label }: { started: string; dates: string[]; total: number; day: number; label: string }) {
  const filled = new Set(dates);
  const cols = total <= 32 ? 7 : total <= 100 ? 13 : 28;
  const base = Date.parse(started + "T00:00Z");
  const cells: ReactNode[] = [];
  for (let i = 0; i < total; i += 1) {
    const iso = new Date(base + i * 86400000).toISOString().slice(0, 10);
    const cls = filled.has(iso) ? "gw-cell on" : i + 1 === day ? "gw-cell today" : "gw-cell";
    cells.push(<span key={i} className={cls} title={iso} />);
  }
  return (
    <div className="gw-wall" role="img" aria-label={label} style={{ "--wall-cols": cols } as CSSProperties}>
      {cells}
    </div>
  );
}

export type PlanDraft = { title: string; detail: string; reward: string; penalty: string; allowSelfUnlock: boolean };

const EXAMPLE_DRAFT: PlanDraft = {
  title: "Ten-minute morning stretch",
  detail: "Before any screens, right after waking up.",
  reward: "The group's coffee is on me",
  penalty: "I buy the group's coffee",
  allowSelfUnlock: false,
};

const EMPTY_DRAFT: PlanDraft = { title: "", detail: "", reward: "", penalty: "", allowSelfUnlock: false };

export function MemberCard({
  member, plans, dates, cycle, strings, isMe, isLeader, amLeader, readOnly,
  onCheckin, onReveal, onSavePlan, onDeletePlan, onRemoveMember, onMakeLeader,
}: {
  member: Member; plans: Plan[]; dates: string[]; cycle: Cycle | null; strings: UiStrings;
  isMe: boolean; isLeader: boolean; amLeader: boolean; readOnly: boolean;
  onCheckin: (note: string) => Promise<string | null>;
  onReveal: (planId: string) => void;
  onSavePlan: (draft: PlanDraft, planId: string | null) => Promise<boolean>;
  onDeletePlan: (planId: string) => void;
  onRemoveMember: (memberId: string) => void;
  onMakeLeader: (memberId: string) => void;
}) {
  const [note, setNote] = useState("");
  const [checkMsg, setCheckMsg] = useState("");
  const [editing, setEditing] = useState<"new" | string | null>(null);
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);

  const checkedToday = dates.includes(new Date().toISOString().slice(0, 10));
  const done = Math.min(dates.length, cycle?.day || dates.length);
  const rate = Math.round((done / Math.max(cycle?.day || dates.length, 1)) * 100);
  const initials = member.name.split(/\s+/).map((w) => w.slice(0, 1)).slice(0, 2).join("").toUpperCase();

  function openEditor(plan: Plan | null, withDraft: PlanDraft | null = null) {
    setDraft(plan
      ? { title: plan.title, detail: plan.detail ?? "", reward: plan.stake_reward ?? "", penalty: plan.stake_penalty ?? "", allowSelfUnlock: plan.allow_self_unlock }
      : withDraft ?? EMPTY_DRAFT);
    setEditing(plan ? plan.id : "new");
  }

  async function checkin() {
    if (busy || checkedToday) return;
    setBusy(true);
    const err = await onCheckin(note.trim());
    setBusy(false);
    setCheckMsg(err === "already" ? strings.alreadyChecked : err ? strings.errGeneric : strings.toastChecked);
    if (!err) setNote("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !draft.title.trim()) return;
    setBusy(true);
    const ok = await onSavePlan({ ...draft, title: draft.title.trim() }, editing === "new" ? null : editing);
    setBusy(false);
    if (ok) { setEditing(null); setCheckMsg(strings.toastSaved); } else setCheckMsg(strings.errGeneric);
  }

  return (
    <article className={`gw-card gw-member-card${isMe ? " gw-mine" : ""}`} aria-label={member.name}>
      <div className="gw-card-head">
        <span className="gw-avatar" aria-hidden="true">{initials}</span>
        <div className="gw-card-id">
          <p className="gw-name">
            {member.name}
            {isMe ? <span className="gw-you"> ({strings.memberYou})</span> : null}
            {isLeader ? <span className="pill pill-amber">{strings.leaderBadge}</span> : <span className="pill pill-muted">{strings.memberBadge}</span>}
          </p>
          <p className="gw-roleline">
            <span className="gw-progress">{formatMessage(strings.progress, { done, total: cycle?.day || dates.length })}</span>
            <span className="gw-rate">{formatMessage(strings.completion, { rate })}</span>
          </p>
        </div>
        {amLeader && !isMe && !readOnly ? (
          <div className="gw-member-actions">
            <button type="button" className="ss-linklike" onClick={() => onMakeLeader(member.user_id)}>{strings.makeLeader}</button>
            <button type="button" className="ss-linklike" onClick={() => { if (window.confirm(formatMessage(strings.confirmRemove, { name: member.name }))) onRemoveMember(member.user_id); }}>
              {strings.removeMember}
            </button>
          </div>
        ) : null}
      </div>

      {plans.length === 0 ? (
        isMe && !readOnly ? (
          <div className="gw-example">
            <p className="pill pill-amber">{strings.exampleBadge}</p>
            <p className="gw-entry-title">{EXAMPLE_DRAFT.title}</p>
            <p className="gw-entry-detail">{EXAMPLE_DRAFT.detail}</p>
            <div className="gw-row">
              <button type="button" className="ss-secondary" onClick={() => openEditor(null, EXAMPLE_DRAFT)}>{strings.exampleUse}</button>
              <button type="button" className="ss-secondary" onClick={() => openEditor(null)}>{strings.addPlan}</button>
            </div>
          </div>
        ) : (
          <p className="gw-quiet">{strings.planNone}</p>
        )
      ) : (
        <ul className="gw-entries">
          {plans.map((entry) => {
            const mineVisible = entry.revealed || (isMe && entry.self_unlocked && Boolean(entry.stake_reward || entry.stake_penalty));
            return (
              <li key={entry.id} className="gw-entry">
                <p className="gw-entry-title">{entry.title}</p>
                {entry.detail ? <p className="gw-entry-detail">{entry.detail}</p> : null}
                {mineVisible ? (
                  <div className="gw-stake-lines">
                    {isMe && entry.self_unlocked && !entry.revealed ? <span className="pill pill-amber">{strings.unlockedBadge}</span> : null}
                    <p className="gw-stake-line"><strong>{strings.planReward}:</strong> {entry.stake_reward ?? "—"}</p>
                    <p className="gw-stake-line"><strong>{strings.planPenalty}:</strong> {entry.stake_penalty ?? "—"}</p>
                  </div>
                ) : (
                  <div className="gw-stake-sealed">
                    <span className="pill pill-amber">{strings.sealBadge}</span>
                    <p className="gw-quiet">{isMe ? strings.stakeSealedText : strings.sealedNote}</p>
                    {isMe && entry.allow_self_unlock && !entry.self_unlocked && !readOnly ? (
                      <button type="button" className="ss-linklike" onClick={() => onReveal(entry.id)}>{strings.revealMine}</button>
                    ) : null}
                  </div>
                )}
                {isMe && !readOnly ? (
                  <div className="gw-entry-actions">
                    <button type="button" className="ss-linklike" onClick={() => openEditor(entry)}>{strings.editPlan}</button>
                    <button type="button" className="ss-linklike" onClick={() => onDeletePlan(entry.id)}>{strings.deletePlan}</button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {isMe && !readOnly ? (
        <div className="gw-checkin">
          <div className="gw-checkin-row">
            <input
              className="gw-input gw-note"
              aria-label={strings.checkinNoteLabel}
              placeholder={strings.checkinNotePlaceholder}
              value={note}
              maxLength={140}
              onChange={(event) => setNote(event.target.value)}
            />
            <button type="button" className="ss-primary gw-checkin-btn" disabled={checkedToday || busy} aria-disabled={checkedToday || undefined} onClick={checkin}>
              {checkedToday ? strings.checkedIn : strings.checkinToday}
            </button>
          </div>
          <p className="gw-status" role="status" aria-live="polite">{checkMsg}</p>
        </div>
      ) : null}

      <div className="gw-wallwrap">
        {cycle ? <CheckWall started={cycle.started_at} dates={dates} total={cycle.days_total} day={cycle.archived ? 0 : cycle.day} label={strings.wallLabel} /> : null}
        <p className="gw-walllegend">{strings.wallLegend}</p>
      </div>

      {editing !== null && isMe && !readOnly ? (
        <form className="gw-editor" onSubmit={save}>
          <label className="gw-label" htmlFor={`habit-${member.user_id}`}>
            {strings.planHabit}
            <input id={`habit-${member.user_id}`} className="gw-input" value={draft.title} maxLength={120} required onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </label>
          <label className="gw-label" htmlFor={`how-${member.user_id}`}>
            {strings.planHow}
            <input id={`how-${member.user_id}`} className="gw-input" value={draft.detail} maxLength={200} onChange={(event) => setDraft({ ...draft, detail: event.target.value })} />
          </label>
          <div className="gw-editor-split">
            <label className="gw-label" htmlFor={`reward-${member.user_id}`}>
              {strings.planReward}
              <input id={`reward-${member.user_id}`} className="gw-input" value={draft.reward} maxLength={160} onChange={(event) => setDraft({ ...draft, reward: event.target.value })} />
            </label>
            <label className="gw-label" htmlFor={`penalty-${member.user_id}`}>
              {strings.planPenalty}
              <input id={`penalty-${member.user_id}`} className="gw-input" value={draft.penalty} maxLength={160} onChange={(event) => setDraft({ ...draft, penalty: event.target.value })} />
            </label>
          </div>
          <label className="gw-check">
            <input type="checkbox" checked={draft.allowSelfUnlock} onChange={(event) => setDraft({ ...draft, allowSelfUnlock: event.target.checked })} />
            {strings.allowSelfUnlock}
          </label>
          <div className="gw-row">
            <button type="submit" className="ss-primary" aria-busy={busy || undefined}>{busy ? strings.saving : strings.savePlan}</button>
            <button type="button" className="ss-secondary" onClick={() => setEditing(null)}>{strings.cancel}</button>
          </div>
        </form>
      ) : null}
    </article>
  );
}
