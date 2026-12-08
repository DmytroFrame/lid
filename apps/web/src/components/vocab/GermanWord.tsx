import { GENDER_COLORS, genderOf, splitArticle, type Gender } from '@lid/core/vocab';

/** A German word coloured by noun gender: der blue, die red, das green, plural grey. */
export function GermanWord({ word, gender, className = '' }: { word: string; gender?: Gender | null; className?: string }) {
  const g = genderOf(word, gender);
  const { article, base } = splitArticle(word);
  return (
    <span className={`de-word ${className}`} lang="de" dir="ltr" style={g ? { color: GENDER_COLORS[g] } : undefined}>
      {article && <b className="de-article">{article} </b>}
      {base}
      {g === 'pl' && <small className="de-plural"> (Pl.)</small>}
    </span>
  );
}
