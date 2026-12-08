import type { LivePerson } from '@lid/shared/live';
import { Avatar } from '@/components/profile/Avatar';
import { TrLine } from '@/components/question/QuestionParts';
import { answerOrder, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';

const LETTERS = ['A', 'B', 'C', 'D'];

/** One progress bar per answer: share of votes, optionally the correct answer and who chose it. */
export function VoteBars({
  q,
  counts,
  correct,
  myVote,
  voters,
  showTr,
}: {
  q: Question;
  counts: number[];
  correct: number | null;
  myVote?: number | null;
  voters?: (LivePerson & { choice: number })[] | null;
  showTr?: boolean;
}) {
  const numbering = useStore((s) => s.settings.numbering);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="vote-bars">
      {answerOrder(q, numbering).map((i, pos) => {
        const pct = total ? Math.round((counts[i] / total) * 100) : 0;
        const cls = correct === i ? 'correct' : myVote === i && correct !== null ? 'wrong' : '';
        return (
          <div key={i} className={`vote-bar ${cls} ${myVote === i ? 'mine' : ''}`}>
            <div className="vote-fill" style={{ width: `${pct}%` }} />
            <div className="vote-content">
              <span className="answer-letter">{LETTERS[pos]}</span>
              <span className="answer-text" lang="de">
                {q.a[i]}
                {showTr && <TrLine q={q} part={i} />}
              </span>
              <span className="vote-num">
                {counts[i]} · {pct}%
              </span>
            </div>
            {voters && voters.some((v) => v.choice === i) && (
              <div className="vote-voters">
                {voters
                  .filter((v) => v.choice === i)
                  .map((v) => (
                    <span key={v.id} className="voter">
                      <Avatar emoji={v.emoji} color={v.color} size={22} /> {v.name}
                    </span>
                  ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
