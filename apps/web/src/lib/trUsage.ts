/**
 * Questions whose translation (whole question or a single word) was used since they were last answered.
 * The flag travels with the next answer to the server for the translation-usage statistics.
 */
const used = new Set<string>();

export const noteTranslation = (qid: string) => used.add(qid);

/** Returns whether a translation was used for `qid` and resets it for the next attempt. */
export function takeTranslation(qid: string): boolean {
  const was = used.has(qid);
  used.delete(qid);
  return was;
}
