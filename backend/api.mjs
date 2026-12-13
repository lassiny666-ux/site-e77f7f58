// The Worker's backend: every /api route the plan's backend contract declares,
// serving Group Habit Tracker's real loop — create or join a group, record the
// round's habit plans with stakes kept hidden, check in each day, archive the
// round when it ends, and read the history. Identity in this free-first launch
// is a device claim token the Worker issues and the browser stores: no sign-in
// is shown anywhere yet, but every route still enforces membership and
// write-ownership server-side, and Google sign-in (dormant until the owner's
// GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET land on the Worker) binds onto the
// same users table.

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CYCLE_LENGTHS = ["week", "month", "quarter", "year"];
const SESSION_COOKIE = "ght_session";

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const newId = (prefix) => prefix + "_" + hex(crypto.getRandomValues(new Uint8Array(12)));
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const joinCode = () => { const bytes = crypto.getRandomValues(new Uint8Array(6)); return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join(""); };
async function sha256(text) { return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))); }
const nowIso = () => new Date().toISOString();
const today = () => nowIso().slice(0, 10);

// The pricing contract (.shipsite/plan/pricing.md), as the Worker enforces it:
// every limit below is checked on the write it guards, and /api/pay/plan
// reports the same numbers to the pages.
const TIERS = {
  free: { active_groups: 1, members_per_group: 10, cycle_lengths: ["week", "month"], archive_retention_cycles: 1, csv_export: false, email_reminders: false },
  pro: { active_groups: 5, members_per_group: 25, cycle_lengths: CYCLE_LENGTHS, archive_retention_cycles: 999, csv_export: true, email_reminders: true },
  team: { active_groups: 20, members_per_group: 100, cycle_lengths: CYCLE_LENGTHS, archive_retention_cycles: 9999, csv_export: true, email_reminders: true, member_reports: true },
};
const tierOf = (user) => TIERS[user?.plan] ?? TIERS.free;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (code, status, extra = {}) => json({ error: code, ...extra }, status);
const redirect = (location) => new Response(null, { status: 302, headers: { location } });
const needDb = (env) => (env.DB ? null : fail("database_unavailable", 503));

const run = (env, sql, ...params) => env.DB.prepare(sql).bind(...params).run();
const all = async (env, sql, ...params) => (await env.DB.prepare(sql).bind(...params).all()).results ?? [];
const first = async (env, sql, ...params) => (await env.DB.prepare(sql).bind(...params).first()) ?? null;
const count = async (env, sql, ...params) => { const row = await env.DB.prepare(sql).bind(...params).first(); return row ? Number(Object.values(row)[0] ?? 0) : 0; };

async function readBody(request) {
  try { const body = await request.json(); return body && typeof body === "object" ? body : {}; }
  catch { return null; }
}
const clean = (value, max) => { const text = String(value ?? "").trim(); return text ? text.slice(0, max) : null; };

// ---- dates: ISO calendar dates, UTC ----
function cycleEnd(start, length) {
  const [y, m, d] = start.split("-").map(Number);
  const months = { month: 1, quarter: 3, year: 12 }[length] ?? 0;
  const end = length === "week" ? new Date(Date.UTC(y, m - 1, d + 7)) : new Date(Date.UTC(y, m - 1 + months, d));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));
const dayDiff = (a, b) => Math.round((Date.parse(b + "T00:00Z") - Date.parse(a + "T00:00Z")) / 86400000);
const dayOffset = (iso, days) => new Date(Date.parse(iso + "T00:00Z") + days * 86400000).toISOString().slice(0, 10);
const cycleDays = (start, end) => dayDiff(start, end) + 1;

// ---- identity: device claim tokens, or the Google session cookie once
// sign-in is on. Both resolve to the same users table. ----
async function actorForRequest(env, request) {
  const token = request.headers.get("x-member-token") ?? "";
  if (/^[a-f0-9]{64}$/.test(token)) {
    const user = await first(env, "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?", await sha256(token));
    if (user) return { user, token };
  }
  const match = /(?:^|;\s*)ght_session=([a-f0-9]{64})/.exec(request.headers.get("cookie") ?? "");
  if (match) {
    const user = await first(env, "SELECT s.user_id AS id, u.name, u.email, u.plan, u.google_sub FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?", await sha256(match[1]));
    if (user) return { user, token: null };
  }
  return { user: null, token: null };
}
async function createUser(env, name) {
  const id = newId("u");
  const display = clean(name, 40) ?? "Member";
  await run(env, "INSERT INTO users (id, name, plan, created_at) VALUES (?, ?, 'free', ?)", id, display, nowIso());
  return { id, name: display, plan: "free" };
}
async function createSession(env, userId) {
  const token = newToken();
  await run(env, "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", await sha256(token), userId, new Date(Date.now() + 315360000000).toISOString());
  return token;
}
// Resolve the acting member, issuing a claim identity when the visitor has
// none yet (free-first: this is how a group starts with no account at all).
async function resolveActor(env, request, body) {
  const known = await actorForRequest(env, request);
  if (known.user) return known;
  const user = await createUser(env, body?.member_name);
  return { user, token: await createSession(env, user.id) };
}
const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email ?? null, plan: user.plan ?? "free" });
const sessionCookie = (token) => `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
const clearedCookie = () => `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// ---- groups, cycles, archives ----
const activeCycle = (env, groupId) => first(env, "SELECT * FROM cycles WHERE group_id = ? AND archived = 0 ORDER BY number DESC LIMIT 1", groupId);
const cycleByNumber = (env, groupId, number) => first(env, "SELECT * FROM cycles WHERE group_id = ? AND number = ?", groupId, number);
const membersOf = (env, groupId) => all(env, "SELECT gm.user_id, gm.role, gm.joined_at, u.name FROM group_members gm JOIN users u ON u.id = gm.user_id WHERE gm.group_id = ? ORDER BY gm.joined_at, gm.user_id", groupId);
const membershipOf = (env, groupId, userId) => first(env, "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", groupId, userId);

function cycleSummary(cycle, group) {
  if (!cycle) return null;
  const total = Math.max(1, cycleDays(cycle.started_at, cycle.ends_at));
  const ended = today() > cycle.ends_at;
  return {
    number: cycle.number,
    cycle_length: group.cycle_length,
    started_at: cycle.started_at,
    ends_at: cycle.ends_at,
    ended,
    archived: Boolean(cycle.archived),
    days_total: total,
    day: Math.min(total, Math.max(1, dayDiff(cycle.started_at, today()) + 1)),
  };
}

function archiveResults(members, rows, total) {
  const datesByUser = new Map();
  for (const row of rows) { if (!datesByUser.has(row.user_id)) datesByUser.set(row.user_id, new Set()); datesByUser.get(row.user_id).add(row.date); }
  return members.map((member) => {
    const dates = [...(datesByUser.get(member.user_id) ?? [])].sort();
    let best = 0, streakRun = 0, previous = null;
    for (const date of dates) { streakRun = previous && dayDiff(previous, date) === 1 ? streakRun + 1 : 1; best = Math.max(best, streakRun); previous = date; }
    let streak = 0;
    if (dates.length) { streak = 1; let cursor = dates.at(-1); while (dates.includes(dayOffset(cursor, -1))) { streak += 1; cursor = dayOffset(cursor, -1); } }
    return { member_id: member.user_id, name: member.name, checked_days: dates.length, completion_rate: total ? Math.round((dates.length / total) * 100) : 0, streak, best_streak: best };
  });
}

// The round is over: seal it read-only and reveal the stakes it kept hidden.
async function archiveCycle(env, group, cycle) {
  const members = await membersOf(env, group.id);
  const rows = await all(env, "SELECT user_id, date FROM checkins WHERE group_id = ? AND date BETWEEN ? AND ?", group.id, cycle.started_at, cycle.ends_at);
  const total = Math.max(1, cycleDays(cycle.started_at, cycle.ends_at));
  const archive = { cycle_length: group.cycle_length, stakes: group.hidden_stakes ?? null, results: archiveResults(members, rows, total) };
  await run(env, "UPDATE cycles SET archived = 1, archive_json = ? WHERE group_id = ? AND number = ?", JSON.stringify(archive), group.id, cycle.number);
  return { cycle_number: cycle.number, started_at: cycle.started_at, ended_at: cycle.ends_at, archived_at: nowIso(), ...archive };
}

// The server archives a finished round the moment anyone reads the group
// (T4: the cycle's end reveals the stakes and freezes the history).
async function ensureArchive(env, group) {
  const cycle = await activeCycle(env, group.id);
  if (cycle && today() > cycle.ends_at) await archiveCycle(env, group, cycle);
}

// Members' habit-plan entries: their stakes stay folded for everyone (the
// owner included) until the round is archived — or, when the entry allows it,
// the owner can reveal their own in advance.
function publicPlan(plan, viewer, cycleArchived) {
  const own = viewer && plan.user_id === viewer.id;
  const revealed = cycleArchived || Boolean(own && plan.self_unlocked);
  return {
    id: plan.id,
    user_id: plan.user_id,
    cycle_number: plan.cycle_number,
    title: plan.title,
    detail: plan.detail ?? null,
    allow_self_unlock: Boolean(plan.allow_self_unlock),
    self_unlocked: Boolean(plan.self_unlocked),
    revealed,
    stake_reward: revealed ? plan.stake_reward ?? null : null,
    stake_penalty: revealed ? plan.stake_penalty ?? null : null,
    created_at: plan.created_at,
  };
}

const parseArchive = (row) => { try { return JSON.parse(row.archive_json ?? "{}"); } catch { return {}; } };

// ---- routes ----
export async function handleApiRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/api";
  const method = request.method.toUpperCase();
  const origin = url.origin;

  if (path === "/api/health" && method === "GET") return json({ ok: true, service: "group-habit-tracker" });

  // Auth (Google sign-in is dormant until the owner's keys are on the Worker;
  // the pages of this launch never link here).
  if (path === "/api/auth/config" && method === "GET") {
    const sign_in_ready = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
      return json({ provider: "google", configured: sign_in_ready, sign_in_ready });
  }
  if (path === "/api/auth/google/start" && method === "GET") {
    if (!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)) return fail("google_auth_not_configured", 409);
    const state = newToken();
    const params = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state });
    return new Response(null, { status: 302, headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, "set-cookie": `ght_state=${await sha256(state)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
  }
  if (path === "/api/auth/google/callback" && method === "GET") {
    const missing = needDb(env); if (missing) return missing;
    if (!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)) return redirect(`${origin}/groups/?auth=unconfigured`);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const expected = /(?:^|;\s*)ght_state=([a-f0-9]{64})/.exec(request.headers.get("cookie") ?? "")?.[1];
    if (!code || !state || expected !== (await sha256(state))) return redirect(`${origin}/groups/?auth=error`);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${origin}/api/auth/google/callback`, grant_type: "authorization_code" }) });
    if (!tokenResponse.ok) return redirect(`${origin}/groups/?auth=error`);
    const claimsResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${(await tokenResponse.json()).access_token}` } });
    if (!claimsResponse.ok) return redirect(`${origin}/groups/?auth=error`);
    const claims = await claimsResponse.json();
    let user = await first(env, "SELECT * FROM users WHERE google_sub = ?", claims.sub);
    if (!user) {
      const known = await actorForRequest(env, request);
      if (known.user) {
        await run(env, "UPDATE users SET google_sub = ?, email = ?, name = COALESCE(?, name) WHERE id = ?", claims.sub, claims.email ?? null, claims.name ?? null, known.user.id);
        user = await first(env, "SELECT * FROM users WHERE id = ?", known.user.id);
      } else {
        const id = newId("u");
        await run(env, "INSERT INTO users (id, google_sub, email, name, plan, created_at) VALUES (?, ?, ?, ?, 'free', ?)", id, claims.sub, claims.email ?? null, claims.name ?? "Member", nowIso());
        user = await first(env, "SELECT * FROM users WHERE id = ?", id);
      }
    }
    const session = await createSession(env, user.id);
    return new Response(null, { status: 302, headers: { location: `${origin}/groups/?auth=ok`, "set-cookie": sessionCookie(session) } });
  }
  if (path === "/api/auth/me" && method === "GET") {
    const missing = needDb(env); if (missing) return missing;
    const { user } = await actorForRequest(env, request);
    return user ? json({ user: publicUser(user) }) : fail("unauthorized", 401);
  }
  if (path === "/api/auth/logout" && method === "POST") {
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "set-cookie": clearedCookie() } });
  }

  // Groups
  if (path === "/api/groups" && method === "GET") {
    const missing = needDb(env); if (missing) return missing;
    const { user } = await actorForRequest(env, request);
    if (!user) return fail("unauthorized", 401);
    const rows = await all(env,
      "SELECT g.id, g.name, g.join_code, g.cycle_length, g.status, g.created_at, gm.role, c.number AS cycle_number, c.started_at, c.ends_at, c.archived," +
      "(SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count " +
      "FROM group_members gm JOIN groups g ON g.id = gm.group_id LEFT JOIN cycles c ON c.group_id = g.id AND c.archived = 0 " +
      "WHERE gm.user_id = ? ORDER BY g.created_at DESC, g.id", user.id);
    return json({ groups: rows.map((row) => ({ id: row.id, name: row.name, join_code: row.join_code, role: row.role, status: row.status, member_count: row.member_count, cycle: cycleSummary(row.number ? { number: row.cycle_number, started_at: row.started_at, ends_at: row.ends_at, archived: row.archived } : null, row) })) });
  }
  if (path === "/api/groups" && method === "POST") {
    const missing = needDb(env); if (missing) return missing;
    const body = await readBody(request);
    if (body === null) return fail("invalid_json", 400);
    const name = clean(body.name, 60);
    if (!name) return fail("invalid_name", 422, { detail: "Give the group a name." });
    const length = String(body.cycle_length ?? "");
    if (!CYCLE_LENGTHS.includes(length)) return fail("invalid_cycle_length", 422, { detail: "cycle_length must be week, month, quarter or year." });
    const start = isDate(body.start_date) ? body.start_date : today();
    if (start < today()) return fail("invalid_start_date", 422, { detail: "The start date cannot be in the past." });
    const actor = await resolveActor(env, request, body);
    const tier = tierOf(actor.user);
    if (!tier.cycle_lengths.includes(length)) {
      return fail("plan_limit", 402, { detail: "cycle_length_pro", allowed: tier.cycle_lengths, upgrade: { tier: "pro", message: "Pro runs quarter and year cycles." } });
    }
    const led = await count(env, "SELECT COUNT(*) AS n FROM groups WHERE owner_id = ? AND status = 'active'", actor.user.id);
    if (led >= tier.active_groups) {
      return fail("limit_active_groups", 409, { limit: tier.active_groups, upgrade: { tier: "pro", message: "Pro runs 5 active groups at once." } });
    }
    const id = newId("grp");
    const rules = clean(body.rules, 500);
    const stakes = clean(body.hidden_stakes, 200);
    let code = joinCode();
    for (let attempt = 0; ; attempt++) {
      try {
        await run(env, "INSERT INTO groups (id, owner_id, name, cycle_length, rules, hidden_stakes, join_code, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)", id, actor.user.id, name, length, rules, stakes, code, nowIso());
        break;
      } catch (error) {
        if (String(error).includes("UNIQUE") && attempt < 4) code = joinCode(); else throw error;
      }
    }
    const end = cycleEnd(start, length);
    await run(env, "INSERT INTO cycles (id, group_id, number, started_at, ends_at) VALUES (?, ?, 1, ?, ?)", newId("cyc"), id, start, end);
    await run(env, "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'leader', ?)", id, actor.user.id, nowIso());
    return json({
      group: { id, name, cycle_length: length, rules, status: "active" },
      join_code: code,
      invite_link: `${origin}/groups/?join=${code}`,
      cycle: { number: 1, cycle_length: length, started_at: start, ends_at: end, ended: false, archived: false, days_total: cycleDays(start, end), day: 1 },
      user: { id: actor.user.id, name: actor.user.name },
      token: actor.token,
    }, 201);
  }
  if (path === "/api/groups/join" && method === "POST") {
    const missing = needDb(env); if (missing) return missing;
    const body = await readBody(request);
    if (body === null) return fail("invalid_json", 400);
    const code = String(body?.code ?? "").trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) return fail("invalid_code", 422, { detail: "A join code is six letters and digits." });
    const group = await first(env, "SELECT * FROM groups WHERE join_code = ?", code);
    if (!group) return fail("not_found", 404, { detail: "No group uses this code. Ask the leader for it again." });
    const actor = await resolveActor(env, request, body);
    const existing = await membershipOf(env, group.id, actor.user.id);
    if (existing) {
      const cycle = await activeCycle(env, group.id);
      return json({ group: { id: group.id, name: group.name, cycle_length: group.cycle_length, rules: group.rules, status: group.status, join_code: group.join_code }, cycle: cycleSummary(cycle, group), member: { role: existing.role }, user: publicUser(actor.user), token: actor.token, already_member: true });
    }
    const owner = await first(env, "SELECT * FROM users WHERE id = ?", group.owner_id);
    const memberCount = await count(env, "SELECT COUNT(*) AS n FROM group_members WHERE group_id = ?", group.id);
    if (memberCount >= tierOf(owner).members_per_group) {
      return fail("limit_members", 409, { limit: tierOf(owner).members_per_group, upgrade: { tier: owner?.plan === "free" ? "pro" : "team", message: owner?.plan === "free" ? "Pro groups hold up to 25 members." : "Team groups hold up to 100 members." } });
    }
    await run(env, "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", group.id, actor.user.id, nowIso());
    const cycle = await activeCycle(env, group.id);
    return json({ group: { id: group.id, name: group.name, cycle_length: group.cycle_length, rules: group.rules, status: group.status, join_code: group.join_code }, cycle: cycleSummary(cycle, group), member: { role: "member" }, user: publicUser(actor.user), token: actor.token }, 201);
  }

  // A public, read-only name lookup so an invite link lands on a card that
  // says which group it leads to before the visitor types anything.
  if (path === "/api/groups/join-preview" && method === "GET") {
    const missing = needDb(env); if (missing) return missing;
    const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(code)) return fail("invalid_code", 422);
    const group = await first(env, "SELECT name FROM groups WHERE join_code = ?", code);
    if (!group) return fail("invalid_code", 404);
    return json({ name: group.name });
  }

  const groupMatch = /^\/api\/groups\/([A-Za-z0-9_-]+)(\/.*)?$/.exec(path);
  if (groupMatch) {
    const missing = needDb(env); if (missing) return missing;
    const groupId = groupMatch[1];
    const rest = groupMatch[2] ?? "";
    const group = await first(env, "SELECT * FROM groups WHERE id = ?", groupId);
    const { user } = await actorForRequest(env, request);
    const membership = group && user ? await membershipOf(env, group.id, user.id) : null;
    if (!group || !membership) return fail("not_found", 404);
    if (rest === "" && method === "GET") {
      await ensureArchive(env, group);
      const requested = Number(url.searchParams.get("cycle") ?? 0);
      const active = await activeCycle(env, group.id);
      const cycle = requested ? await cycleByNumber(env, group.id, requested) : active ?? (await first(env, "SELECT * FROM cycles WHERE group_id = ? ORDER BY number DESC LIMIT 1", group.id));
      if (!cycle) return fail("not_found", 404);
      const cycleArchived = Boolean(cycle.archived);
      const members = await membersOf(env, group.id);
      const plans = await all(env, "SELECT * FROM plans WHERE group_id = ? AND cycle_number = ? ORDER BY created_at, id", group.id, cycle.number);
      const checkins = await all(env, "SELECT user_id, date, note FROM checkins WHERE group_id = ? AND date BETWEEN ? AND ? ORDER BY date, user_id", group.id, cycle.started_at, cycle.ends_at);
      const leader = await first(env, "SELECT plan FROM users WHERE id = ?", group.owner_id);
      const archiveRows = await all(env, "SELECT number, archive_json FROM cycles WHERE group_id = ? AND archived = 1 ORDER BY number DESC", group.id);
      const retention = tierOf(leader).archive_retention_cycles;
      return json({
        group: { id: group.id, name: group.name, rules: group.rules, status: group.status, join_code: group.join_code, leader_id: group.owner_id, cycle_length: group.cycle_length, hidden_stakes: cycleArchived ? group.hidden_stakes ?? null : null },
        cycle: cycleSummary(cycle, group),
        members,
        plans: plans.map((plan) => publicPlan(plan, user, cycleArchived)),
        checkins,
        my: { id: user.id, name: user.name, role: membership.role },
        archives: { count: archiveRows.length, hidden_count: Math.max(0, archiveRows.length - retention), retention },
      });
    }
    if (rest === "/archive" && method === "POST") {
      if (membership.role !== "leader") return fail("forbidden", 403, { detail: "Only the group's leader archives the round." });
      const active = await activeCycle(env, group.id);
      if (!active) {
        const last = await first(env, "SELECT * FROM cycles WHERE group_id = ? AND archived = 1 ORDER BY number DESC LIMIT 1", group.id);
        if (last) return json({ archive: { cycle_number: last.number, started_at: last.started_at, ended_at: last.ends_at, ...parseArchive(last) } });
        return fail("not_found", 404);
      }
      if (today() <= active.ends_at) return fail("cycle_not_ended", 409, { detail: "The round has not ended yet.", ends_at: active.ends_at });
      return json({ archive: await archiveCycle(env, group, active) });
    }
    if (rest === "/cycles" && method === "POST") {
      if (membership.role !== "leader") return fail("forbidden", 403, { detail: "Only the group's leader opens the next round." });
      const body = await readBody(request);
      if (body === null) return fail("invalid_json", 400);
      const active = await activeCycle(env, group.id);
      if (active) return fail("cycle_not_ended", 409, { detail: "Archive the current round first.", ends_at: active.ends_at });
      const length = String(body.cycle_length ?? group.cycle_length);
      if (!CYCLE_LENGTHS.includes(length)) return fail("invalid_cycle_length", 422, { detail: "cycle_length must be week, month, quarter or year." });
      const start = isDate(body.start_date) ? body.start_date : today();
      if (start < today()) return fail("invalid_start_date", 422, { detail: "The start date cannot be in the past." });
      const leader = await first(env, "SELECT * FROM users WHERE id = ?", group.owner_id);
      if (!tierOf(leader).cycle_lengths.includes(length)) {
        return fail("plan_limit", 402, { detail: "cycle_length_pro", allowed: tierOf(leader).cycle_lengths, upgrade: { tier: "pro", message: "Pro runs quarter and year cycles." } });
      }
      const next = (await count(env, "SELECT COALESCE(MAX(number), 0) AS n FROM cycles WHERE group_id = ?", group.id)) + 1;
      const end = cycleEnd(start, length);
      await run(env, "INSERT INTO cycles (id, group_id, number, started_at, ends_at) VALUES (?, ?, ?, ?, ?)", newId("cyc"), group.id, next, start, end);
      await run(env, "UPDATE groups SET cycle_length = ? WHERE id = ?", length, group.id);
      return json({ cycle: { number: next, cycle_length: length, started_at: start, ends_at: end, ended: false, archived: false, days_total: cycleDays(start, end), day: 1 } }, 201);
    }
    if (rest === "/archives" && method === "GET") {
      const leader = await first(env, "SELECT plan FROM users WHERE id = ?", group.owner_id);
      const retention = tierOf(leader).archive_retention_cycles;
      const rows = await all(env, "SELECT * FROM cycles WHERE group_id = ? AND archived = 1 ORDER BY number DESC", group.id);
      const visible = rows.slice(0, retention);
      return json({
        archives: visible.map((row) => ({ cycle_number: row.number, started_at: row.started_at, ended_at: row.ends_at, ...parseArchive(row) })),
        hidden_count: Math.max(0, rows.length - visible.length),
        retention,
        csv_export: tierOf(leader).csv_export,
      });
    }
    const exportMatch = /^\/archives\/(\d+)\/export$/.exec(rest);
    if (exportMatch && method === "GET") {
      const leader = await first(env, "SELECT * FROM users WHERE id = ?", group.owner_id);
      if (!tierOf(leader).csv_export) return fail("plan_limit", 402, { detail: "csv_export_pro", upgrade: { tier: "pro", message: "Pro exports a round's check-in history as CSV." } });
      const row = await cycleByNumber(env, group.id, Number(exportMatch[1]));
      if (!row || !row.archived) return fail("not_found", 404);
      const members = await membersOf(env, group.id);
      const nameById = new Map(members.map((m) => [m.user_id, m.name]));
      const rows = await all(env, "SELECT user_id, date, note FROM checkins WHERE group_id = ? AND date BETWEEN ? AND ? ORDER BY date, user_id", group.id, row.started_at, row.ends_at);
      const escape = (text) => `"${String(text ?? "").replace(/"/g, '""')}"`;
      const lines = ["date,member,note", ...rows.map((r) => [r.date, escape(nameById.get(r.user_id) ?? r.user_id), escape(r.note ?? "")].join(","))];
      return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="cycle-${row.number}-checkins.csv"`, "cache-control": "no-store" } });
    }
    const memberMatch = /^\/members\/([A-Za-z0-9_-]+)$/.exec(rest);
    if (memberMatch) {
      const targetId = memberMatch[1];
      const target = targetId === user.id ? { user_id: user.id, role: membership.role } : await first(env, "SELECT gm.user_id, gm.role FROM group_members gm WHERE gm.group_id = ? AND gm.user_id = ?", group.id, targetId);
      if (!target) return fail("not_found", 404);
      if (method === "DELETE") {
        if (target.role === "leader") return fail("leader_cannot_leave", 403, { detail: "Hand the leader role to another member first." });
        if (target.user_id === user.id) {
          // A member can leave, or leave and delete their own data in the group.
          if (url.searchParams.get("purge") === "1") {
            await run(env, "DELETE FROM checkins WHERE group_id = ? AND user_id = ?", group.id, user.id);
            await run(env, "DELETE FROM plans WHERE group_id = ? AND user_id = ?", group.id, user.id);
          }
          await run(env, "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", group.id, user.id);
          return json({ ok: true, removed: target.user_id, purged: url.searchParams.get("purge") === "1" });
        }
        if (membership.role !== "leader") return fail("forbidden", 403, { detail: "Only the group's leader removes a member." });
        await run(env, "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", group.id, target.user_id);
        return json({ ok: true, removed: target.user_id });
      }
      if (method === "PATCH") {
        if (membership.role !== "leader") return fail("forbidden", 403, { detail: "Only the group's leader hands over the leader role." });
        const body = await readBody(request);
        if (body?.role !== "leader") return fail("invalid_role", 422, { detail: "The only transfer is role=leader." });
        if (target.role === "leader") return fail("invalid_role", 422, { detail: "That member already leads the group." });
        await run(env, "UPDATE group_members SET role = 'member' WHERE group_id = ? AND user_id = ?", group.id, user.id);
        await run(env, "UPDATE group_members SET role = 'leader' WHERE group_id = ? AND user_id = ?", group.id, target.user_id);
        return json({ ok: true, leader_id: target.user_id });
      }
    }

    // Habit-plan entries
    if (rest === "/plans" && method === "POST") {
      const body = await readBody(request);
      if (body === null) return fail("invalid_json", 400);
      const active = await activeCycle(env, group.id);
      if (!active) return fail("cycle_archived", 409, { detail: "This round is archived. The leader opens the next round to plan again." });
      const title = clean(body.title, 80);
      if (!title) return fail("invalid_title", 422, { detail: "Give the habit a name." });
      const id = newId("pln");
      await run(env, "INSERT INTO plans (id, group_id, cycle_number, user_id, title, detail, stake_reward, stake_penalty, allow_self_unlock, self_unlocked, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
        id, group.id, active.number, user.id, title, clean(body.detail, 300), clean(body.stake_reward, 120), clean(body.stake_penalty, 120), body.allow_self_unlock ? 1 : 0, nowIso());
      const plan = await first(env, "SELECT * FROM plans WHERE id = ?", id);
      return json({ plan: publicPlan(plan, user, false) }, 201);
    }
    const planMatch = /^\/plans\/([A-Za-z0-9_-]+)(\/reveal)?$/.exec(rest);
    if (planMatch) {
      const plan = await first(env, "SELECT * FROM plans WHERE id = ? AND group_id = ?", planMatch[1], group.id);
      if (!plan) return fail("not_found", 404);
      if (plan.user_id !== user.id) return fail("forbidden", 403, { detail: "Each member plans their own habits." });
      if (planMatch[2] === "/reveal") {
        if (method !== "POST") return fail("method_not_allowed", 405);
        if (!plan.allow_self_unlock) return fail("self_unlock_disabled", 403, { detail: "This entry does not allow an early peek. Edit it and turn on 'allow self unlock'." });
        await run(env, "UPDATE plans SET self_unlocked = 1 WHERE id = ?", plan.id);
        return json({ plan: publicPlan({ ...plan, self_unlocked: 1 }, user, false) });
      }
      const active = await activeCycle(env, group.id);
      if (!active || active.number !== plan.cycle_number) return fail("cycle_archived", 409, { detail: "Archived rounds cannot be edited." });
      if (method === "PATCH") {
        const body = await readBody(request);
        if (body === null) return fail("invalid_json", 400);
        const title = body.title !== undefined ? clean(body.title, 80) : plan.title;
        if (!title) return fail("invalid_title", 422, { detail: "Give the habit a name." });
        await run(env, "UPDATE plans SET title = ?, detail = ?, stake_reward = ?, stake_penalty = ?, allow_self_unlock = ? WHERE id = ?",
          title,
          body.detail !== undefined ? clean(body.detail, 300) : plan.detail,
          body.stake_reward !== undefined ? clean(body.stake_reward, 120) : plan.stake_reward,
          body.stake_penalty !== undefined ? clean(body.stake_penalty, 120) : plan.stake_penalty,
          body.allow_self_unlock !== undefined ? (body.allow_self_unlock ? 1 : 0) : plan.allow_self_unlock,
          plan.id);
        return json({ plan: publicPlan(await first(env, "SELECT * FROM plans WHERE id = ?", plan.id), user, false) });
      }
      if (method === "DELETE") {
        await run(env, "DELETE FROM plans WHERE id = ?", plan.id);
        return json({ ok: true });
      }
    }
  }

  // Daily check-ins
  if (path === "/api/checkins" && method === "POST") {
    const missing = needDb(env); if (missing) return missing;
    const body = await readBody(request);
    if (body === null) return fail("invalid_json", 400);
    const { user } = await actorForRequest(env, request);
    if (!user) return fail("unauthorized", 401);
    const groupId = clean(body.group_id, 64);
    if (!groupId) return fail("invalid_group", 422, { detail: "Which group is this check-in for?" });
    const group = await first(env, "SELECT * FROM groups WHERE id = ?", groupId);
    const membership = group && await membershipOf(env, group.id, user.id);
    if (!group || !membership) return fail("not_found", 404);
    await ensureArchive(env, group);
    const cycle = await activeCycle(env, group.id);
    if (!cycle) return fail("cycle_archived", 409, { detail: "This round has ended and is archived. The leader opens the next round." });
    const date = isDate(body.date) ? body.date : today();
    if (date < cycle.started_at || date > cycle.ends_at || date > today()) {
      return fail("date_outside_cycle", 422, { detail: "That date is outside the current round.", cycle: { started_at: cycle.started_at, ends_at: cycle.ends_at } });
    }
    const note = clean(body.note, 500);
    const existing = await first(env, "SELECT * FROM checkins WHERE group_id = ? AND user_id = ? AND date = ?", group.id, user.id, date);
    if (existing) {
      if (note !== null && note !== (existing.note ?? "")) {
        await run(env, "UPDATE checkins SET note = ? WHERE group_id = ? AND user_id = ? AND date = ?", note, group.id, user.id, date);
        return json({ checkin: { id: existing.id, member_id: user.id, group_id: group.id, date, note }, updated: true });
      }
      return fail("already_checked_in", 409, { checkin: { id: existing.id, member_id: user.id, group_id: group.id, date: existing.date } });
    }
    const id = newId("chk");
    await run(env, "INSERT INTO checkins (id, group_id, user_id, date, note, created_at) VALUES (?, ?, ?, ?, ?, ?)", id, group.id, user.id, date, note, nowIso());
    return json({ checkin: { id, member_id: user.id, group_id: group.id, date, note } }, 201);
  }

  // Selling funnel: the contract's plans, read-only while this launch is free.
  if (path === "/api/pay/plan" && method === "GET") {
    const proLimits = TIERS.pro, teamLimits = TIERS.team;
    return json({
      provider: "stripe",
      mode: env.STRIPE_SECRET_KEY ? (String(env.STRIPE_SECRET_KEY).startsWith("sk_live_") || String(env.STRIPE_SECRET_KEY).startsWith("rk_live_") ? "live" : "test") : "unconfigured",
      currency: "USD",
      entry_offer: { id: "pro-intro", tier: "pro", label: "$1 for your first month", terms: "New customers only, then $7 a month", checkout: "coming_soon" },
      plans: [
        { id: "free", tier: "free", name: "Free", price_usd: { monthly: 0 }, checkout: null,
          limits: TIERS.free,
          features: ["One active group with an invite link and join code", "Daily check-in and the full group progress board", "Week and month cycles, one archived round kept", "Joining is free — members never pay"] },
        { id: "pro", tier: "pro", name: "Pro", recommended: true, price_usd: { monthly: 7, annual: 70 }, checkout: "coming_soon",
          intro_offer: { first_period_price_usd: 1, label: "$1 for your first month", terms: "New customers only, then $7 a month" },
          limits: proLimits,
          features: ["5 active groups at once", "Up to 25 members per group", "Quarter and year cycles", "Full archive history and CSV export", "Email reminders for the whole group"] },
        { id: "pro-annual", tier: "pro", name: "Pro annual", parent: "pro", price_usd: { annual: 70 }, checkout: "coming_soon",
          limits: proLimits,
          features: ["Everything in Pro", "Billed $70 once a year — save 17%"] },
        { id: "team", tier: "team", name: "Team", price_usd: { monthly: 19, annual: 190 }, checkout: "coming_soon",
          limits: teamLimits,
          features: ["20 active groups at once", "Up to 100 members per group", "Member progress reports", "Leader console for bulk management"] },
        { id: "team-annual", tier: "team", name: "Team annual", parent: "team", price_usd: { annual: 190 }, checkout: "coming_soon",
          limits: teamLimits,
          features: ["Everything in Team", "Billed $190 once a year — save 17%"] },
      ],
    });
  }
  if (path === "/api/pay/status" && method === "GET") {
    return json({ keysBound: Boolean(env.STRIPE_SECRET_KEY ?? env.PAYMENT_SECRET_KEY), mode: "none", provider: "stripe", project: env.SHIPSITE_PROJECT_ID ?? null, products: [] });
  }
  if (path === "/api/pay/checkout" && method === "POST") return fail("payments_not_ready", 503, { detail: "Checkout is not wired yet: this launch is free." });
  if (path === "/api/pay/checkout" && method === "GET") return redirect(`${origin}/pricing/`);
  if (path === "/api/pay/return" && method === "GET") return redirect(`${origin}/pricing/`);
  if (path === "/api/pay/webhook" && method === "POST") return fail("webhook_secret_missing", 400);

  // Contact inbox
  if (path === "/api/_site/contact" && method === "POST") {
    const missing = needDb(env); if (missing) return missing;
    const body = await readBody(request);
    if (body === null) return fail("invalid_json", 400);
    const email = clean(body.email, 200);
    const message = clean(body.message, 5000);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("contact_invalid_email", 422, { detail: "Give an email address we can reply to." });
    if (!message) return fail("contact_invalid_message", 422, { detail: "Write the message." });
    const id = newId("msg");
    await run(env, "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)", id, clean(body.path, 200), JSON.stringify({ name: clean(body.name, 100), email, message }), nowIso());
    return json({ ok: true, id });
  }

  // Measurement events (aggregate: this launch has no consent flow, so no
  // session id is ever stored).
  if (path === "/api/_site/events" && method === "POST") {
    if (!env.DB) return json({ ok: true });
    const body = await readBody(request);
    if (body === null) return fail("invalid_json", 400);
    const name = String(body.name ?? "").trim();
    if (!/^[a-zA-Z0-9_.:-]{1,40}$/.test(name)) return fail("invalid_name", 422);
    await run(env, "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, NULL)", newId("evt"), name, clean(body.path, 200), JSON.stringify(body.props ?? {}).slice(0, 1000), nowIso());
    return json({ ok: true });
  }

  return fail("not_found", 404);
}
