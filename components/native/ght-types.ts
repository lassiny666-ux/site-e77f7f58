// Shared shapes for the groups workspace: what the Worker's API answers and
// what the example board (sample data, labeled as such in the UI) contains.
// One page's client components import from here; the server page never does.

export type Cycle = {
  number: number;
  cycle_length: string;
  started_at: string;
  ends_at: string;
  ended: boolean;
  archived: boolean;
  days_total: number;
  day: number;
};

export type GroupRow = {
  id: string;
  name: string;
  join_code: string;
  role: string;
  status: string;
  member_count: number;
  cycle: Cycle | null;
};

export type Member = { user_id: string; role: string; joined_at: string; name: string };

export type Plan = {
  id: string;
  user_id: string;
  cycle_number: number;
  title: string;
  detail: string | null;
  allow_self_unlock: boolean;
  self_unlocked: boolean;
  revealed: boolean;
  stake_reward: string | null;
  stake_penalty: string | null;
  created_at: string;
};

export type Checkin = { user_id: string; date: string; note: string | null };

export type Board = {
  group: {
    id: string;
    name: string;
    rules: string;
    status: string;
    join_code: string;
    leader_id: string;
    cycle_length: string;
    hidden_stakes: string | null;
  };
  cycle: Cycle;
  members: Member[];
  plans: Plan[];
  checkins: Checkin[];
  my: { id: string; name: string; role: string };
  archives: { count: number; hidden_count: number; retention: number };
};

export type Archive = {
  cycle_number: number;
  started_at: string;
  ended_at: string;
  cycle_length: string;
  stakes: string | null;
  results: { member_id: string; name: string; checked_days: number; completion_rate: number; streak: number; best_streak: number }[];
};

const isoOffset = (days: number) => new Date(Date.parse(new Date().toISOString().slice(0, 10) + "T00:00Z") + days * 86400000).toISOString().slice(0, 10);

const dayList = (from: number, to: number) => {
  const out: string[] = [];
  for (let d = from; d <= to; d += 1) out.push(isoOffset(d));
  return out;
};

// Sample data for the labeled example group (T8): a real-looking month of a
// three-member group. Every view renders it under the "Example group —
// sample data" badge and never saves it anywhere.
export function exampleBoard(): Board {
  const started = isoOffset(-8);
  const ends = isoOffset(21);
  return {
    group: {
      id: "example",
      name: "Sunrise stretch club",
      rules: "Stretch ten minutes each morning before screens. Miss a day, own it in the chat.",
      status: "active",
      join_code: "STRETCH",
      leader_id: "u_example_sam",
      cycle_length: "month",
      hidden_stakes: null,
    },
    cycle: { number: 1, cycle_length: "month", started_at: started, ends_at: ends, ended: false, archived: false, days_total: 30, day: 9 },
    members: [
      { user_id: "u_example_sam", role: "leader", joined_at: started, name: "Sam" },
      { user_id: "u_example_rin", role: "member", joined_at: started, name: "Rin" },
    ],
    plans: [
      { id: "pln_example_1", user_id: "u_example_sam", cycle_number: 1, title: "Ten-minute morning stretch", detail: "Before any screens, right after waking up.", allow_self_unlock: false, self_unlocked: false, revealed: false, stake_reward: null, stake_penalty: null, created_at: started },
      { id: "pln_example_2", user_id: "u_example_rin", cycle_number: 1, title: "Stretch plus a glass of water", detail: "Counts when both are done before breakfast.", allow_self_unlock: true, self_unlocked: true, revealed: true, stake_reward: "The group's coffee is on Sam", stake_penalty: "I post my sleepy bedhead photo in the chat", created_at: started },
    ],
    checkins: [
      ...dayList(-8, -2).map((date) => ({ user_id: "u_example_sam", date, note: null as string | null })),
      ...dayList(-5, -1).map((date) => ({ user_id: "u_example_rin", date, note: "Felt stiff, did it anyway." })),
    ],
    my: { id: "u_example_sam", name: "You", role: "leader" },
    archives: { count: 0, hidden_count: 0, retention: 1 },
  };
}
