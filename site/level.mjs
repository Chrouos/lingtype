// How far a reader has come: one level for the plate, the names over heads and the board.
// It follows from everything ever earned, so it needs no record of its own, and spending takes nothing away.
export const MOST = 999;
// Each level asks for more than the one before.
export const needed = level => Math.round(150 * (level - 1) ** 1.8 / 10) * 10;
export function levelOf(xp) {
  const all = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0; let level = 1; while (level < MOST && needed(level + 1) <= all) level++;
  const from = needed(level), need = needed(level + 1) - from;
  return { level, have:Math.min(need, all - from), need, rank:[35, 20, 10, 5, 1].findIndex(least => level >= least) };
}
