"use client";

// The /groups/ workspace root: routes between the three states of the page —
// the my-groups list, the join card an invite link lands on, and the group
// board — entirely client-side around the device claim token. Deep links
// /groups/<id>/ and /groups/?join=CODE both land here.

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import { apiGet, apiSend, getToken, saveToken } from "./ght-api";
import { GroupBoard } from "./GroupBoard";
import { cycleLabelOf } from "./MemberCard";
import { exampleBoard, type GroupRow } from "./ght-types";

export function GroupsWorkspace({ strings }: { strings: UiStrings }) {
  const [phase, setPhase] = useState<"loading" | "list" | "join" | "board">("loading");
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [boardId, setBoardId] = useState("");
  const [cycleNumber, setCycleNumber] = useState<number | null>(null);
  const [example, setExample] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [joinName, setJoinName] = useState("");
  const [joinMsg, setJoinMsg] = useState("");
  const [joinLimit, setJoinLimit] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [token, setToken] = useState("");
  const [restoreCode, setRestoreCode] = useState("");
  const [claimMsg, setClaimMsg] = useState("");
  const [copied, setCopied] = useState(false);

  const loadGroups = useCallback(async () => {
    setPhase("loading");
    const { status, body } = await apiGet("/api/groups");
    const rows = Array.isArray(body.groups) ? (body.groups as GroupRow[]) : [];
    setGroups(status === 200 ? rows : []);
    setPhase("list");
  }, []);

  const preview = useCallback(async (code: string) => {
    const { status, body } = await apiGet(`/api/groups/join-preview?code=${encodeURIComponent(code)}`);
    setPreviewName(status === 200 && body.name ? String(body.name) : "");
  }, []);

  const route = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const join = (params.get("join") ?? "").trim().toUpperCase();
    const cycleParam = params.get("cycle");
    const match = /^\/groups\/([A-Za-z0-9_-]+)\/?$/.exec(window.location.pathname);
    if (params.get("auth") === "error") setToast(strings.errGeneric);
    setExample(false);
    if (join) {
      setJoinCode(join);
      setPhase("join");
      void preview(join);
    } else if (match) {
      setBoardId(match[1]);
      setCycleNumber(cycleParam ? Number(cycleParam) || null : null);
      setPhase("board");
    } else {
      void loadGroups();
    }
  }, [loadGroups, preview, strings.errGeneric]);

  useEffect(() => {
    route();
    setToken(getToken());
    window.addEventListener("popstate", route);
    return () => window.removeEventListener("popstate", route);
  }, [route]);

  function openGroup(id: string) {
    setBoardId(id);
    setCycleNumber(null);
    setPhase("board");
    window.history.pushState({}, "", `/groups/${id}/`);
  }

  function openCycle(n: number | null) {
    if (n == null) {
      setCycleNumber(null);
      window.history.pushState({}, "", `/groups/${boardId}/`);
    } else {
      setCycleNumber(n);
      window.history.pushState({}, "", `/groups/${boardId}/?cycle=${n}`);
    }
  }

  function exitBoard() {
    setPhase("loading");
    window.history.pushState({}, "", "/groups/");
    void loadGroups();
  }

  async function submitJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (joinBusy) return;
    if (!joinName.trim()) { setJoinMsg(strings.needName); return; }
    setJoinBusy(true);
    setJoinMsg("");
    setJoinLimit(false);
    const { status, body } = await apiSend("/api/groups/join", { method: "POST", body: JSON.stringify({ code: joinCode, member_name: joinName.trim() }) });
    setJoinBusy(false);
    const group = body.group as { id?: string } | undefined;
    if ((status === 200 || status === 201) && group?.id) {
      if (body.token) saveToken(String(body.token));
      setBoardId(group.id);
      setCycleNumber(null);
      setPhase("board");
      window.history.pushState({}, "", `/groups/${group.id}/`);
    } else if (status === 404) {
      setJoinMsg(strings.groupNotFound);
    } else if (status === 409) {
      setJoinLimit(true);
      setJoinMsg(strings.limitProMembers);
    } else {
      setJoinMsg(strings.errGeneric);
    }
  }

  async function restore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = restoreCode.trim();
    if (!/^[A-Za-z0-9_-]{8,}$/.test(code)) { setClaimMsg(strings.errGeneric); return; }
    saveToken(code);
    setClaimMsg(strings.claimRestored);
    setToken(code);
    await loadGroups();
  }

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setClaimMsg(strings.copyFailed);
    }
  }

  return (
    <div className="gw-shell">
      {toast ? <p className="gw-toast" role="status" aria-live="polite">{toast}</p> : null}

      {phase === "loading" ? <p className="gw-lead" role="status" aria-live="polite">{strings.loadingGroups}</p> : null}

      {phase === "join" ? (
        <section className="gw-panel" aria-label={strings.joinTitle}>
          <h1 className="gw-title">{strings.joinTitle}</h1>
          <p className="gw-lead">
            {previewName
              ? formatMessage(strings.joinLead, { name: previewName })
              : formatMessage(strings.joinFallback, { code: joinCode })}
          </p>
          <form className="gw-join-form" onSubmit={submitJoin} noValidate>
            <label className="gw-label" htmlFor="gw-join-name">
              {strings.yourName}
              <input id="gw-join-name" className="gw-input" value={joinName} maxLength={40} placeholder={strings.namePlaceholder} autoComplete="off" onChange={(event) => setJoinName(event.target.value)} />
            </label>
            <div className="gw-row">
              <button type="submit" className="ss-primary" aria-busy={joinBusy || undefined}>{joinBusy ? strings.joining : strings.join}</button>
            </div>
          </form>
          {joinMsg ? <p className="gw-status" role="alert">{joinMsg}{joinLimit ? <> <a href="/pricing/">{strings.seePricing}</a></> : null}</p> : null}
        </section>
      ) : null}

      {phase === "board" ? (
        <GroupBoard strings={strings} id={boardId} cycleNumber={cycleNumber} example={example ? exampleBoard() : undefined} onExit={exitBoard} onOpenCycle={openCycle} />
      ) : null}

      {phase === "list" ? (
        <>
          <h1 className="gw-title">{strings.identityTitle}</h1>
          {example ? (
            <GroupBoard strings={strings} id="example" cycleNumber={null} example={exampleBoard()} onExit={() => setExample(false)} onOpenCycle={() => undefined} />
          ) : groups.length === 0 ? (
            <section className="gw-panel gw-empty">
              <p className="gw-lead">{strings.noGroups}</p>
              <div className="gw-row">
                <a className="ss-primary" href="/">{strings.createFirst}</a>
                <button type="button" className="ss-secondary" onClick={() => setExample(true)}>{strings.viewExample}</button>
              </div>
            </section>
          ) : (
            <ul className="gw-cards">
              {groups.map((group) => (
                <li key={group.id} className="gw-card gw-group-card">
                  <p className="gw-name">{group.name}</p>
                  <p className="gw-roleline">
                    {group.cycle ? <span className="pill pill-accent">{cycleLabelOf(strings, group.cycle.cycle_length)}</span> : null}
                    {group.cycle && !group.cycle.archived ? (
                      <span className="pill pill-muted">{formatMessage(strings.dayXofY, { day: group.cycle.day, total: group.cycle.days_total })}</span>
                    ) : (
                      <span className="pill pill-muted">{strings.archivedBadge}</span>
                    )}
                    {group.role === "leader" ? <span className="pill pill-amber">{strings.leaderBadge}</span> : null}
                  </p>
                  <p className="gw-quiet">{formatMessage(strings.memberCount, { count: group.member_count })}</p>
                  <div className="gw-row">
                    <button type="button" className="ss-secondary" onClick={() => openGroup(group.id)}>{strings.openGroup}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {token ? (
            <section className="gw-panel" aria-label={strings.claimTitle}>
              <h2>{strings.claimTitle}</h2>
              <p className="gw-quiet">{strings.claimNote}</p>
              <div className="gw-invite-row">
                <span className="gw-inline-label">{strings.claimCode}</span>
                <code className="gw-claim-code">{token}</code>
                <button type="button" className="ss-secondary ss-copy" onClick={copyToken}>{copied ? strings.copied : strings.copy}</button>
              </div>
              <form className="gw-claim-restore" onSubmit={restore} noValidate>
                <label className="gw-label" htmlFor="gw-restore">
                  {strings.claimRestore}
                  <input id="gw-restore" className="gw-input" value={restoreCode} maxLength={80} placeholder={strings.restorePlaceholder} autoComplete="off" onChange={(event) => setRestoreCode(event.target.value)} />
                </label>
                <div className="gw-row">
                  <button type="submit" className="ss-secondary">{strings.claimRestore}</button>
                </div>
              </form>
              {claimMsg ? <p className="gw-status" role="status" aria-live="polite">{claimMsg}</p> : null}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
