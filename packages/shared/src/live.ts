/** Protocol of the live test ("Live-Test"): a teacher shows a question on every phone at once. */

export type LivePhase = 'idle' | 'waiting' | 'question' | 'results';

export type LivePerson = { id: string; name: string; emoji: string; color: number };

/** Client → server */
export type LiveCommand =
  | { t: 'hello'; token: string }
  | { t: 'vote'; choice: number }
  // teacher only
  | { t: 'start' }
  | { t: 'ask'; qid: string }
  | { t: 'close' }
  | { t: 'next' }
  | { t: 'end' };

/** What every participant sees. */
export type LiveState = {
  phase: LivePhase;
  online: number;
  teacher: LivePerson | null;
  qid: string | null;
  /** Number of participants who have voted in the current round. */
  answered: number;
  /** This client's vote in the current round. */
  myVote: number | null;
  /** Revealed only in the results phase (for the teacher: always). */
  correct: number | null;
  /** Votes per answer index; students get them only in the results phase. */
  counts: number[] | null;
  /** Teacher only: who chose what. */
  voters: (LivePerson & { choice: number })[] | null;
  /** The receiving client may control the session (role teacher). */
  canTeach: boolean;
};

/** Server → client */
export type LiveMessage = { t: 'state'; state: LiveState } | { t: 'error'; error: 'unauthorized' | 'forbidden' | 'busy' };
