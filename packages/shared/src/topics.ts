/**
 * Topic modules modelled on the "Lernkarten-Übersicht" of the Landeszentrale für politische Bildung BW.
 * That sheet uses the 2013 numbering; the 2025 BAMF catalogue renumbered the questions, so the
 * assignment below was redone by question content. Every general question 1–300 appears exactly once.
 */
export type Area = 'politik' | 'geschichte' | 'gesellschaft';

export type Topic = { id: string; area: Area; name: string; ids: number[] };

export const AREAS: Record<Area, { name: string; color: string }> = {
  politik: { name: 'Politik in der Demokratie', color: '#ffc800' },
  geschichte: { name: 'Geschichte und Verantwortung', color: '#1cb0f6' },
  gesellschaft: { name: 'Mensch und Gesellschaft', color: '#58cc02' },
};

export const TOPICS: Topic[] = [
  // ---- Politik in der Demokratie ----
  { id: 'verfassungsorgane', area: 'politik', name: 'Verfassungsorgane', ids: [135, 142, 144, 145, 148, 149, 150, 156, 161, 162, 164, 165, 170, 171, 172, 173, 174, 175, 176, 177, 178] },
  { id: 'verfassungsprinzipien', area: 'politik', name: 'Verfassungsprinzipien', ids: [72, 74, 80, 100, 103, 104, 106, 107, 121, 124, 129, 130, 131, 132, 138, 147, 152, 154, 241] },
  { id: 'foederalismus', area: 'politik', name: 'Föderalismus', ids: [101, 102, 139, 140, 146, 153, 155, 157, 158, 159, 180, 181] },
  { id: 'sozialsystem', area: 'politik', name: 'Sozialsystem', ids: [122, 123, 126, 216, 217, 218, 249] },
  { id: 'grundrechte', area: 'politik', name: 'Grundrechte', ids: [69, 73, 75, 76, 77, 78, 81, 82, 83, 84, 85, 86, 88, 89, 90, 91, 92, 93] },
  { id: 'wahlen', area: 'politik', name: 'Wahlen und Beteiligung', ids: [134, 136, 183, 184, 187, 188, 189, 190, 191, 192, 194, 195, 196, 197, 198, 199, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213] },
  { id: 'parteien', area: 'politik', name: 'Parteien', ids: [79, 87, 137, 141, 143, 163, 166, 168, 169, 179, 182, 185, 186] },
  { id: 'staatsaufgaben', area: 'politik', name: 'Aufgaben des Staates', ids: [127, 128, 167, 244] },
  { id: 'pflichten', area: 'politik', name: 'Pflichten', ids: [112, 229, 247] },
  { id: 'staatssymbole', area: 'politik', name: 'Staatssymbole', ids: [58, 59, 60, 62, 99, 105, 125, 220] },
  { id: 'kommune', area: 'politik', name: 'Kommune', ids: [108, 109, 110, 111, 113] },
  { id: 'arbeit', area: 'politik', name: 'Arbeit und Wirtschaft', ids: [214, 215, 219, 221, 223, 224, 225, 226, 227, 228, 231, 232, 233, 234] },
  { id: 'recht', area: 'politik', name: 'Recht und Alltag', ids: [114, 115, 116, 117, 118, 120, 235, 236, 237, 238, 239, 240, 242, 243, 246, 252, 253, 256, 257, 258, 262, 266, 272, 277] },
  // ---- Geschichte und Verantwortung ----
  { id: 'ns', area: 'geschichte', name: 'Nationalsozialismus und seine Folgen', ids: [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 29, 32, 66, 133, 151, 193, 200, 245] },
  { id: 'nach1945', area: 'geschichte', name: 'Wichtige Stationen nach 1945', ids: [3, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 31, 33, 34, 35, 36, 37, 38, 41, 47, 50, 51, 54, 55, 56, 57, 63, 67, 160] },
  { id: 'wiedervereinigung', area: 'geschichte', name: 'Wiedervereinigung', ids: [18, 39, 40, 42, 43, 44, 45, 46, 48, 49, 52, 53, 61, 64, 65, 68] },
  { id: 'europa', area: 'geschichte', name: 'Deutschland in Europa', ids: [273, 274, 275, 276, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 297] },
  // ---- Mensch und Gesellschaft ----
  { id: 'religion', area: 'gesellschaft', name: 'Religiöse Vielfalt', ids: [30, 70, 71, 95, 96, 97, 98, 119, 248, 298, 299, 300] },
  { id: 'bildung', area: 'gesellschaft', name: 'Bildung und Familie', ids: [230, 250, 251, 254, 255, 259, 260, 261, 263, 264, 265, 269, 270, 271] },
  { id: 'migration', area: 'gesellschaft', name: 'Migrationsgeschichte', ids: [293, 294, 295, 296] },
  { id: 'interkulturell', area: 'gesellschaft', name: 'Interkulturelles Zusammenleben', ids: [94, 222, 267, 268] },
];

export const STATE_TOPIC_ID = 'land';

const byQuestion = new Map<string, string>();
for (const t of TOPICS) for (const n of t.ids) byQuestion.set(String(n), t.id);

/** Topic of a question id ("1".."300"); state questions ("BY-3") belong to the state topic. */
export function topicOf(qid: string): string {
  return byQuestion.get(qid) ?? STATE_TOPIC_ID;
}
