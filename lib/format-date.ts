// "2026-12-15" → "December 15, 2026", built by hand so server and client agree.
const UPDATED_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function formatUpdated(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return m && d ? `${UPDATED_MONTHS[m - 1]} ${d}, ${y}` : iso;
}
