// Converts the MIT-licensed dataset from github.com/leben-in-deutschland/leben-in-deutschland-app
// into the compact files used by this app.
// Usage: node scripts/import-data.mjs <path-to-cloned-repo>
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const repo = process.argv[2];
if (!repo) {
  console.error('Usage: node scripts/import-data.mjs <path-to-leben-in-deutschland-app>');
  process.exit(1);
}

const src = JSON.parse(readFileSync(join(repo, 'src/web/data/question.json'), 'utf8'));
const LETTERS = ['a', 'b', 'c', 'd'];
const PREBUILT_LANGS = ['en', 'uk', 'ar'];

// Numbering of the older catalogue editions (e.g. "Stand 15.04.2014", EinbTestV Anlage 1), which many printed
// learning materials still use. Built once by matching question and answer texts; `order` lists, for each
// answer position in the old edition, the index of that answer in the current catalogue.
const NUMBERING_2014 = JSON.parse(readFileSync(new URL('./data/numbering-2014.json', import.meta.url), 'utf8'));

const questions = [];
const solutions = {};
const tr = Object.fromEntries(PREBUILT_LANGS.map((l) => [l, {}]));

for (const q of src) {
  const id = q.num; // "1".."300" or "BY-3"
  const [state] = id.includes('-') ? id.split('-') : [null];
  const solution = LETTERS.indexOf(q.solution);
  if (solution < 0) throw new Error(`Bad solution for ${id}`);
  questions.push({
    id,
    st: state,
    q: q.question,
    a: LETTERS.map((l) => q[l]),
    s: solution,
    ...(q.image && q.image !== '-' ? { img: q.image.replace('/questions/', '') } : {}),
    ...(NUMBERING_2014[id] ? { o: NUMBERING_2014[id].n, ...(NUMBERING_2014[id].order ? { oo: NUMBERING_2014[id].order } : {}) } : {}),
  });
  solutions[id] = solution;
  for (const lang of PREBUILT_LANGS) {
    const t = q.translation?.[lang];
    if (!t) continue;
    tr[lang][id] = { q: t.question, a: LETTERS.map((l) => t[l]), x: t.context };
  }
}

// Translations are split into chunks of TR_CHUNK questions (by catalogue order), so opening one
// translation downloads ~60 KB instead of the whole language. The server reads the full English file.
const TR_CHUNK = 50;
rmSync('apps/web/public/data/tr', { recursive: true, force: true });
writeFileSync('apps/web/public/data/questions.json', JSON.stringify(questions));
// The API bundles the catalogue (for AI prompts) instead of fetching it at runtime.
writeFileSync('packages/api/data/questions.json', JSON.stringify(questions.map(({ id, q, a, s }) => ({ id, q, a, s }))));
for (const lang of PREBUILT_LANGS) {
  mkdirSync(`apps/web/public/data/tr/${lang}`, { recursive: true });
  for (let i = 0; i < questions.length; i += TR_CHUNK) {
    const chunk = Object.fromEntries(questions.slice(i, i + TR_CHUNK).map((q) => [q.id, tr[lang][q.id]]));
    writeFileSync(`apps/web/public/data/tr/${lang}/${i / TR_CHUNK}.json`, JSON.stringify(chunk));
  }
}
writeFileSync('packages/api/data/en.json', JSON.stringify(tr.en));
writeFileSync('packages/api/data/solutions.json', JSON.stringify(solutions));
cpSync(join(repo, 'src/web/public/questions'), 'apps/web/public/questions', { recursive: true });
cpSync(join(repo, 'src/web/public/states/coat-of-arms'), 'apps/web/public/states', { recursive: true });

console.log(`Imported ${questions.length} questions, ${Object.keys(tr.en).length} translations per language.`);
