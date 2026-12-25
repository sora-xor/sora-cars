// Local standings only. Each round is an independent Stock session with its own settlement.
export const ROUND_STAKES = ['1', '2', '4'] as const;
export type CupResult = { sessionId: string; accounts: string[]; winners: number[] };
export type Cup = { track: number; capacity: number; results: CupResult[]; sessionId?: string };

export function roundTrack(cup: Cup, index: number): number {
  return (cup.track + index) % 3;
}

export function standings(cup: Cup): { account: string; wins: number }[] {
  // Slot numbers may change between rounds. Equal scores retain the first grid's order.
  const scores = new Map((cup.results[0]?.accounts ?? []).map(account => [account, 0]));
  for (const { accounts, winners } of cup.results) {
    for (const slot of winners) {
      const account = accounts[slot];
      scores.set(account, scores.get(account)! + 1);
    }
  }
  return Array.from(scores, ([account, wins]) => ({ account, wins })).sort((a, b) => b.wins - a.wins);
}

// Storage validation checks ID syntax. The Stock SDK checks the checksum before use.
const validSession = (id: unknown): id is string =>
  typeof id === 'string' && /^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u.test(id);

export function parseCup(value: unknown): Cup | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { track, capacity, results, sessionId } = value as Cup;
  if (!Number.isInteger(track) || track < 0 || track > 2 ||
      !Number.isInteger(capacity) || capacity < 2 || capacity > 8 ||
      !Array.isArray(results) || results.length > ROUND_STAKES.length) return null;
  const cup: Cup = { track, capacity, results: [] };
  const sessions = new Set<string>();
  if (sessionId !== undefined) {
    if (results.length === ROUND_STAKES.length || !validSession(sessionId)) return null;
    cup.sessionId = sessionId;
    sessions.add(sessionId.slice(5, 69));
  }
  for (const result of results) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return null;
    const { sessionId: id, accounts, winners } = result;
    if (!validSession(id) || sessions.has(id.slice(5, 69))) return null;
    sessions.add(id.slice(5, 69));
    if (!Array.isArray(accounts) || accounts.length !== capacity ||
        !Array.isArray(winners) || !winners.length || winners.length > capacity) return null;
    const roster = new Set(accounts);
    if (roster.size !== capacity || cup.results[0]?.accounts.some(account => !roster.has(account))) return null;
    for (const account of accounts) {
      if (typeof account !== 'string' || !account || account.length > 16_384 || /[\s\p{C}]/u.test(account)) return null;
    }
    if (new Set(winners).size !== winners.length) return null;
    for (const slot of winners) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= capacity) return null;
    }
    cup.results.push({ sessionId: id, accounts: [...accounts], winners: [...winners] });
  }
  return cup;
}

export function scoreRound(cup: Cup, result: CupResult & { track: number; stake: string }): Cup {
  const round = cup.results.length;
  if (round >= ROUND_STAKES.length) throw new Error('This tournament is complete.');
  if (result.track !== roundTrack(cup, round) || result.stake !== ROUND_STAKES[round] ||
      (cup.sessionId !== undefined && cup.sessionId !== result.sessionId)) {
    throw new Error('Check the circuit, stake and session ID for this round.');
  }
  const next = parseCup({ track: cup.track, capacity: cup.capacity, results: [...cup.results, result] });
  if (!next) throw new Error('Each round needs a new session, the same full grid and valid winning slots.');
  return next;
}
