"use client";

// The group board: header with the round's state, the invite panel (front and
// centre while the group is fresh), the members' plan cards side by side, the
// leader's two powers (member management, archive / next round) and the
// read-only history of past rounds with month + cycle-type filters. Every
// word comes from lib/ui-strings via props.

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import { apiGet, apiSend, getToken, todayIso } from "./ght-api";
import { track } from "@/lib/shipsite-events";
import { MemberCard, cycleLabelOf, type PlanDraft } from "./MemberCard";
import type { Archive, Board, Member, Plan } from "./ght-types";

const CYCLE_DAYS: Record<string, number> = { week: 7, month: 30, quarter: 90, year: 365 };

function dateShort(iso: string): string {
  const d = new Date(iso + (iso.length === 10 ? "T00:00Z" : ""));
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function GroupBoard({ strings, id, cycleNumber, example, onExit, onOpenCycle }: {
  strings: UiStrings; id: string; cycleNumber: number | null; example?: Board;
  onExit: () => void; onOpenCycle: (n: number | null) => void;
}) {
  const [board, setBoard] = useState<Board | null>(example ?? null);
  const [loading, setLoading] = useState(!example);
  const [failed, setFailed] = useState<"" | "not_found" | "generic">("");
  const [toast, setToast] = useState("");
  const [leaderErr, setLeaderErr] = useState("");
  const [roundErr, setRoundErr] = useState("");
  const [csvErr, setCsvErr] = useState("");
  const [archives, setArchives] = useState<Archive[]>([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [newRound, setNewRound] = useState({ length: "week", start: todayIso() });
  const [busy, setBusy] = useState(false);
  const [remindOn, setRemindOn] = useState(false);

  const load = useCallback(async function load() {
    if (example) return;
    setLoading(true);
    setFailed("");
    const { status, body } = await apiGet(`/api/groups/${encodeURIComponent(id)}${cycleNumber ? `?cycle=${cycleNumber}` : ""}`);
    if (status === 200 && body.group) setBoard(body as unknown as Board);
    else setFailed(status === 404 ? "not_found" : "generic");
    setLoading(false);
  }, [id, cycleNumber, example]);

  const loadArchives = useCallback(async function loadArchives() {
    if (example) return;
    const { status, body } = await apiGet(`/api/groups/${encodeURIComponent(id)}/archives`);
    if (status === 200 && Array.isArray(body.archives)) setArchives(body.archives as Archive[]);
  }, [id, example]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadArchives(); }, [loadArchives]);

  const cycle = board?.cycle ?? null;
  const members = board?.members ?? [];
  const plans = board?.plans ?? [];
  const checkins = board?.checkins ?? [];
  const isLeaderView = board ? board.my.role === "leader" : false;
  const readOnly = Boolean(example) || Boolean(cycle?.archived);
  const fresh = members.length <= 1 || plans.length === 0;

  const orderedMembers = useMemo(() => {
    if (!board) return [] as Member[];
    return [...board.members].sort((a, b) =>
      a.user_id === board.my.id ? -1 : b.user_id === board.my.id ? 1 : a.joined_at.localeCompare(b.joined_at));
  }, [board]);

  const plansFor = (userId: string) => plans.filter((p) => p.user_id === userId);
  const datesFor = (userId: string) => checkins.filter((c) => c.user_id === userId).map((c) => c.date);
  const months = Array.from(new Set(archives.map((a) => a.started_at.slice(0, 7)))).sort().reverse();
  const filteredArchives = archives
    .filter((a) => (typeFilter === "all" ? true : a.cycle_length === typeFilter))
    .filter((a) => (monthFilter === "all" ? true : a.started_at.slice(0, 7) === monthFilter))
    .sort((a, b) => b.cycle_number - a.cycle_number);

  // Daily check-in reminder: a strip on the board plus, per device, an
  // optional browser notification while today's check-in is still open.
  const remindKey = `ght-remind-${id}`;
  useEffect(() => {
    try { setRemindOn(window.localStorage.getItem(remindKey) === "1"); } catch { /* storage unavailable */ }
  }, [remindKey]);

  const iCheckedToday = board ? datesFor(board.my.id).includes(todayIso()) : false;
  const remindActive = remindOn && Boolean(cycle) && !cycle?.archived && !cycle?.ended && !iCheckedToday;
  useEffect(() => {
    if (!remindActive || !("Notification" in window) || Notification.permission !== "granted") return;
    const notifiedKey = `ght-notified-${id}`;
    const today = todayIso();
    try {
      if (window.localStorage.getItem(notifiedKey) === today) return;
      window.localStorage.setItem(notifiedKey, today);
      new Notification(document.title, { body: formatMessage(strings.remindLead, { day: cycle?.day ?? 1, total: cycle?.days_total ?? 7 }) });
    } catch { /* storage unavailable */ }
  }, [remindActive, id, strings, cycle?.day, cycle?.days_total]);

  async function toggleRemind() {
    const next = !remindOn;
    setRemindOn(next);
    try { window.localStorage.setItem(remindKey, next ? "1" : "0"); } catch { /* storage unavailable */ }
    if (next && "Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch { /* denied */ }
    }
  }

  async function checkin(note: string): Promise<string | null> {
    const { status } = await apiSend("/api/checkins", { method: "POST", body: JSON.stringify({ group_id: id, note: note || null }) });
    if (status === 201 || status === 200) { await load(); return null; }
    return status === 409 ? "already" : "error";
  }

  async function savePlan(draft: PlanDraft, planId: string | null): Promise<boolean> {
    const payload = {
      title: draft.title,
      detail: draft.detail || null,
      stake_reward: draft.reward || null,
      stake_penalty: draft.penalty || null,
      allow_self_unlock: draft.allowSelfUnlock,
    };
    const { status } = planId
      ? await apiSend(`/api/groups/${encodeURIComponent(id)}/plans/${planId}`, { method: "PATCH", body: JSON.stringify(payload) })
      : await apiSend(`/api/groups/${encodeURIComponent(id)}/plans`, { method: "POST", body: JSON.stringify(payload) });
    if (status === 200 || status === 201) { await load(); return true; }
    return false;
  }

  async function reveal(planId: string) {
    const { status } = await apiSend(`/api/groups/${encodeURIComponent(id)}/plans/${planId}/reveal`, { method: "POST", body: "{}" });
    if (status === 200) await load();
    else setToast(strings.errGeneric);
  }

  async function deletePlan(planId: string) {
    const { status } = await apiSend(`/api/groups/${encodeURIComponent(id)}/plans/${planId}`, { method: "DELETE" });
    if (status === 200) await load();
    else setToast(strings.errGeneric);
  }

  async function removeMember(memberId: string) {
    const { status } = await apiSend(`/api/groups/${encodeURIComponent(id)}/members/${memberId}`, { method: "DELETE" });
    if (status === 200) { await load(); setToast(strings.toastSaved); }
    else setToast(strings.errGeneric);
  }

  async function makeLeader(memberId: string) {
    const { status } = await apiSend(`/api/groups/${encodeURIComponent(id)}/members/${memberId}`, { method: "PATCH", body: JSON.stringify({ role: "leader" }) });
    if (status === 200) { await load(); setToast(strings.toastSaved); }
    else setToast(strings.errGeneric);
  }

  async function leave() {
    if (!board) return;
    if (!window.confirm(strings.confirmLeave)) return;
    const { status } = await apiSend(`/api/groups/${encodeURIComponent(id)}/members/${board.my.id}`, { method: "DELETE" });
    if (status === 200) onExit();
    else setToast(strings.errGeneric);
  }

  async function archiveRound() {
    setBusy(true);
    setLeaderErr("");
    const { status, body } = await apiSend(`/api/groups/${encodeURIComponent(id)}/archive`, { method: "POST", body: "{}" });
    setBusy(false);
    if (status === 200) { setToast(strings.archivedBadge); await load(); await loadArchives(); }
    else if (String(body.error ?? "") === "cycle_not_ended") setLeaderErr(strings.errRoundNotEnded);
    else setLeaderErr(strings.errGeneric);
  }

  async function openNextRound(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setRoundErr("");
    const { status, body } = await apiSend(`/api/groups/${encodeURIComponent(id)}/cycles`, { method: "POST", body: JSON.stringify({ cycle_length: newRound.length, start_date: newRound.start }) });
    setBusy(false);
    if (status === 201 || status === 200) { setToast(strings.toastSaved); await load(); }
    else if (String(body.error ?? "").includes("limit") || status === 402) setRoundErr(strings.limitProCycles);
    else setRoundErr(strings.errGeneric);
  }

  async function exportCsv(n: number) {
    setCsvErr("");
    const token = getToken();
    const res = await fetch(`/api/groups/${encodeURIComponent(id)}/archives/${n}/export`, { headers: token ? { "x-member-token": token } : {} });
    if (!res.ok) { setCsvErr(res.status === 402 ? strings.limitProCsv : strings.errGeneric); return; }
    // The download itself is the key event: report it now (the kit's own
    // dedup keeps this and its click-watcher from double-reporting).
    track("export", { format: "csv" });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `group-habit-round-${n}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copy(text: string, which: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setToast(strings.copyFailed);
    }
  }

  if (loading) return <p className="gw-lead" role="status" aria-live="polite">{strings.loadingGroup}</p>;

  if (!board) {
    return (
      <section className="gw-panel" aria-label={strings.errGeneric}>
        <p className="gw-lead">{failed === "not_found" ? strings.groupNotFound : strings.errGeneric}</p>
        <button type="button" className="ss-secondary" onClick={onExit}>{strings.backToGroups}</button>
      </section>
    );
  }

  const inviteLink = `${typeof window !== "undefined" ? window.location.origin : ""}/groups/?join=${board.group.join_code}`;
  const endDays = CYCLE_DAYS[newRound.length] ?? 30;
  const endDate = (() => {
    const d = new Date(newRound.start + "T00:00Z");
    d.setUTCDate(d.getUTCDate() + endDays - 1);
    return d.toISOString().slice(0, 10);
  })();

  return (
    <div className="gw-board">
      <p className="gw-toast" role="status" aria-live="polite">{toast}</p>

      {example ? <p className="pill pill-amber">{strings.exampleGroupBadge}</p> : null}
      {cycle?.archived && !example ? (
        <div className="gw-banner">
          <span className="pill pill-muted">{strings.archivedBadge}</span>
          <button type="button" className="ss-linklike" onClick={() => onOpenCycle(null)}>{strings.backToCurrent}</button>
        </div>
      ) : null}

      <header className="gw-board-head">
        <div>
          <h1 className="gw-title">{board.group.name}</h1>
          <p className="gw-rules">{board.group.rules}</p>
        </div>
        {cycle ? (
          <div className="gw-board-pills">
            <span className="pill pill-accent">{cycleLabelOf(strings, cycle.cycle_length)}</span>
            <span className="pill pill-muted">{formatMessage(strings.dayXofY, { day: cycle.day, total: cycle.days_total })}</span>
            {cycle.ended && !cycle.archived
              ? <span className="pill pill-amber">{strings.roundEnded}</span>
              : <span className="pill pill-muted">{formatMessage(strings.endsOn, { date: dateShort(cycle.ends_at) })}</span>}
            <span className="pill pill-muted">{formatMessage(strings.memberCount, { count: members.length })}</span>
          </div>
        ) : null}
      </header>

      {cycle && !cycle.archived && !cycle.ended && !example ? (
        <aside className="gw-panel gw-invite gw-remind" aria-label={strings.remindToggle}>
          <p className="gw-quiet">
            {iCheckedToday
              ? strings.remindDone
              : formatMessage(strings.remindLead, { day: cycle.day, total: cycle.days_total })}
          </p>
          <button
            type="button"
            className={remindOn ? "ss-secondary" : "ss-linklike"}
            aria-pressed={remindOn}
            onClick={() => void toggleRemind()}
          >
            {remindOn ? strings.remindOnLabel : strings.remindOffLabel}
          </button>
          <p className="gw-quiet">{strings.remindHint}</p>
        </aside>
      ) : null}

      {fresh && !example ? (
        <section className="gw-panel gw-invite gw-invite-front" aria-label={strings.inviteTitle}>
          <h2>{strings.inviteTitle}</h2>
          <p className="gw-quiet">{strings.inviteLead}</p>
          <div className="gw-invite-row">
            <span className="gw-inline-label">{strings.joinCodeLabel}</span>
            <span className="code-chip">{board.group.join_code}</span>
            <button type="button" className="ss-secondary ss-copy" onClick={() => copy(board.group.join_code, "code")}>{copied === "code" ? strings.copied : strings.copy}</button>
          </div>
          <div className="gw-invite-row">
            <span className="gw-inline-label">{strings.inviteLinkLabel}</span>
            <span className="invite-link">{inviteLink}</span>
            <button type="button" className="ss-secondary ss-copy" onClick={() => copy(inviteLink, "link")}>{copied === "link" ? strings.copied : strings.copy}</button>
          </div>
        </section>
      ) : null}

      <section className="gw-plans" aria-label={strings.plansTitle}>
        <div className="gw-plans-head">
          <h2>{strings.plansTitle}</h2>
          {cycle ? <p className="gw-quiet">{formatMessage(strings.plansLead, { n: cycle.number })}</p> : null}
        </div>
        <div className="gw-wall-cards">
          {orderedMembers.map((member) => (
            <MemberCard
              key={member.user_id}
              member={member}
              plans={plansFor(member.user_id)}
              dates={datesFor(member.user_id)}
              cycle={cycle}
              strings={strings}
              isMe={member.user_id === board.my.id}
              isLeader={member.role === "leader"}
              amLeader={isLeaderView && !readOnly}
              readOnly={readOnly || !cycle}
              onCheckin={checkin}
              onReveal={reveal}
              onSavePlan={savePlan}
              onDeletePlan={deletePlan}
              onRemoveMember={removeMember}
              onMakeLeader={makeLeader}
            />
          ))}
        </div>
      </section>

      {!fresh && !example ? (
        <section className="gw-panel gw-invite" aria-label={strings.inviteTitle}>
          <h2>{strings.inviteTitle}</h2>
          <p className="gw-quiet">{strings.inviteLead}</p>
          <div className="gw-invite-row">
            <span className="gw-inline-label">{strings.joinCodeLabel}</span>
            <span className="code-chip">{board.group.join_code}</span>
            <button type="button" className="ss-secondary ss-copy" onClick={() => copy(board.group.join_code, "code")}>{copied === "code" ? strings.copied : strings.copy}</button>
          </div>
          <div className="gw-invite-row">
            <span className="gw-inline-label">{strings.inviteLinkLabel}</span>
            <span className="invite-link">{inviteLink}</span>
            <button type="button" className="ss-secondary ss-copy" onClick={() => copy(inviteLink, "link")}>{copied === "link" ? strings.copied : strings.copy}</button>
          </div>
        </section>
      ) : null}

      {isLeaderView && cycle && !example ? (
        <section className="gw-panel gw-leader" aria-label={strings.leaderTitle}>
          <h2>{strings.leaderTitle}</h2>
          {cycle.ended && !cycle.archived ? (
            <div className="gw-leader-block">
              <p className="gw-quiet">{strings.roundEnded}</p>
              <button type="button" className="ss-primary" aria-busy={busy || undefined} onClick={archiveRound}>
                {formatMessage(strings.archiveRound, { n: cycle.number })}
              </button>
              <p className="gw-quiet">{strings.archiveHint}</p>
              {leaderErr ? <p className="gw-limit" role="alert">{leaderErr} <a href="/pricing/">{strings.seePricing}</a></p> : null}
            </div>
          ) : null}
          {cycle.archived ? (
            <form className="gw-newround" onSubmit={openNextRound}>
              <label className="gw-label" htmlFor="gw-round-type">
                {strings.newRoundType}
                <select id="gw-round-type" className="gw-select" value={newRound.length} onChange={(event) => setNewRound({ ...newRound, length: event.target.value })}>
                  <option value="week">{strings.cycleWeek}</option>
                  <option value="month">{strings.cycleMonth}</option>
                  <option value="quarter">{strings.cycleQuarter}</option>
                  <option value="year">{strings.cycleYear}</option>
                </select>
              </label>
              <label className="gw-label" htmlFor="gw-round-start">
                {strings.newRoundStart}
                <input id="gw-round-start" type="date" className="gw-input" value={newRound.start} onChange={(event) => setNewRound({ ...newRound, start: event.target.value })} />
              </label>
              <p className="gw-quiet">{formatMessage(strings.newRoundEndsOn, { date: dateShort(endDate) })}</p>
              <div className="gw-row">
                <button type="submit" className="ss-primary" aria-busy={busy || undefined}>{strings.startRound}</button>
              </div>
              {roundErr ? <p className="gw-limit" role="alert">{roundErr} <a href="/pricing/">{strings.seePricing}</a></p> : null}
            </form>
          ) : null}
        </section>
      ) : null}

      {cycle?.ended && !cycle.archived && !isLeaderView ? <p className="gw-quiet">{strings.roundEnded}</p> : null}

      {!example && (archives.length > 0 || (board.archives?.hidden_count ?? 0) > 0) ? (
        <section className="gw-panel gw-history" aria-label={strings.history}>
          <h2>{strings.history}</h2>
          <p className="gw-quiet">{strings.historyLead}</p>
          <div className="gw-filters">
            <label className="gw-inline-label" htmlFor="gw-filter-type">{strings.filterType}
              <select id="gw-filter-type" className="gw-select" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="all">{strings.filterAll}</option>
                <option value="week">{strings.cycleWeek}</option>
                <option value="month">{strings.cycleMonth}</option>
                <option value="quarter">{strings.cycleQuarter}</option>
                <option value="year">{strings.cycleYear}</option>
              </select>
            </label>
            <label className="gw-inline-label" htmlFor="gw-filter-month">{strings.filterMonth}
              <select id="gw-filter-month" className="gw-select" value={monthFilter} onChange={(event) => setMonthFilter(event.target.value)}>
                <option value="all">{strings.filterAll}</option>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {new Date(m + "-01T00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {filteredArchives.length === 0 ? <p className="gw-quiet">{strings.archiveEmpty}</p> : (
            <ul className="gw-archive-list">
              {filteredArchives.map((a) => (
                <li key={a.cycle_number} className="gw-archive-row">
                  <span className="pill pill-accent">{cycleLabelOf(strings, a.cycle_length)}</span>
                  <span className="gw-archive-name">{formatMessage(strings.roundLabel, { n: a.cycle_number })}</span>
                  <span className="gw-archive-dates">{dateShort(a.started_at)} → {dateShort(a.ended_at)}</span>
                  <span className="gw-quiet">{formatMessage(strings.memberCount, { count: a.results.length })}</span>
                  <span className="gw-row">
                    <button type="button" className="ss-secondary" onClick={() => onOpenCycle(a.cycle_number)}>{strings.openArchive}</button>
                    <button type="button" className="ss-secondary" onClick={() => exportCsv(a.cycle_number)}>{strings.exportCsv}</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {csvErr ? <p className="gw-limit" role="alert">{csvErr} <a href="/pricing/">{strings.seePricing}</a></p> : null}
          {(board.archives?.hidden_count ?? 0) > 0 ? (
            <p className="gw-limit">
              {formatMessage(strings.hiddenArchives, { count: board.archives.hidden_count })} <a href="/pricing/">{strings.seePricing}</a>
            </p>
          ) : null}
        </section>
      ) : null}

      {!example ? (
        <div className="gw-board-foot">
          <button type="button" className="ss-linklike" onClick={leave}>{strings.leaveGroup}</button>
          <button type="button" className="ss-linklike" onClick={onExit}>{strings.backToGroups}</button>
        </div>
      ) : (
        <div className="gw-board-foot">
          <button type="button" className="ss-linklike" onClick={onExit}>{strings.backToGroups}</button>
        </div>
      )}
    </div>
  );
}
