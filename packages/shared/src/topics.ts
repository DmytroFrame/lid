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

/**
 * The same topics in the older numbering (Stand April 2013), as printed on the LpB BW "Lernkarten-Übersicht"
 * that classes work with. The sheet lists 50, 69 and 178 under two topics each; they appear in both. It
 * omits 173 and 262, which go where the LpB "Lernkarten 2024" put them (Europa, Grundrechte).
 * Arbeit und Wirtschaft does not exist there.
 */
const IDS_2014: Record<string, number[]> = {
  verfassungsorgane: [13, 20, 28, 31, 42, 43, 44, 48, 55, 57, 58, 70, 71, 72, 74, 75, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 98, 129],
  verfassungsprinzipien: [1, 3, 6, 11, 22, 26, 27, 30, 32, 34, 41, 51, 52, 54, 60, 61, 62, 63, 143, 144, 145, 147, 148],
  foederalismus: [24, 25, 37, 38, 39, 49, 64, 65, 67, 69],
  sozialsystem: [2, 23, 35, 36, 45, 97, 99, 100, 285],
  grundrechte: [4, 7, 8, 9, 10, 12, 14, 15, 16, 17, 18, 19, 101, 135, 262, 267, 274, 277, 278, 281, 289],
  wahlen: [5, 93, 94, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 130, 132, 133, 134],
  parteien: [59, 73, 76, 77, 78, 79, 92, 103],
  staatsaufgaben: [46, 47, 50, 56, 68],
  pflichten: [95, 96, 105, 106, 248, 249, 260, 282],
  staatssymbole: [21, 29, 40, 66, 214, 216],
  kommune: [69, 131, 156, 253, 255, 256, 259, 265, 273, 288],
  arbeit: [],
  recht: [102, 104, 136, 137, 138, 139, 140, 141, 142, 146, 149, 150, 241, 242, 243, 245, 246, 247, 251, 252, 254, 258, 263, 266, 268, 272, 275, 276, 279, 280, 283, 286, 287, 290, 291],
  ns: [152, 153, 154, 155, 157, 158, 159, 160, 161, 162, 163, 164, 170, 175, 176, 177, 179, 184, 220],
  nach1945: [50, 53, 151, 165, 166, 167, 168, 169, 171, 172, 174, 178, 180, 181, 182, 183, 185, 186, 187, 188, 189, 190, 193, 199, 202, 203, 207, 208, 209, 210, 211, 212, 213, 215, 217],
  wiedervereinigung: [191, 192, 194, 195, 196, 197, 198, 200, 201, 204, 205, 206, 218, 219, 228],
  europa: [173, 178, 221, 222, 223, 224, 225, 226, 227, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240],
  religion: [33, 292, 294, 295, 296],
  bildung: [244, 250, 257, 261, 269, 270, 284],
  migration: [297, 298, 299, 300],
  interkulturell: [264, 271, 293],
};
const NAMES_2014: Record<string, string> = { ns: 'Nationalsozialismus & Folgen', bildung: 'Bildung' };

/** Catalogue edition whose numbers a topic's `ids` refer to. */
export type Edition = '2025' | '2014';

const TOPICS_2014: Topic[] = TOPICS.map((t) => ({ ...t, name: NAMES_2014[t.id] ?? t.name, ids: IDS_2014[t.id] })).filter((t) => t.ids.length);

/** Topics with question numbers of the given edition. */
export function topicsFor(edition: Edition): Topic[] {
  return edition === '2014' ? TOPICS_2014 : TOPICS;
}

export const STATE_TOPIC_ID = 'land';

const index = (topics: Topic[]) => new Map(topics.map((t) => [t.id, new Set(t.ids.map(String))] as const));
const members = { '2025': index(TOPICS), '2014': index(TOPICS_2014) };

/**
 * Whether a general question, by its number in the given edition ("1".."300"), belongs to a topic.
 * On the 2013 sheet a few questions sit in two topics.
 */
export function inTopic(n: string, topic: string, edition: Edition = '2025'): boolean {
  return members[edition].get(topic)?.has(n) ?? false;
}
