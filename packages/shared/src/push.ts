import { DAILY_GOAL, type UiLang } from './constants';
import { addDays } from './dates';

/** Notification kinds. daily/streak* are scheduled by the cron, live by the teacher, broadcast by the admin, test by the user. */
export type PushKind = 'daily' | 'streak1' | 'streak2' | 'live' | 'test' | 'broadcast';

/** What the service worker receives (already in the subscriber's language). */
export type PushPayload = { title: string; body: string; tag: string; url: string };

/**
 * Push services of the browsers we support. The server only ever sends to these hosts, so a stored
 * "subscription" cannot turn the worker into a request proxy for arbitrary URLs.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/** Default daily reminder (minutes after local midnight). */
export const DEFAULT_REMIND_AT = 18 * 60;
/** "Streak at risk" alerts like Duolingo: an evening nudge and a last call before midnight. */
export const STREAK_ALERTS = [
  { kind: 'streak1', at: 19 * 60 },
  { kind: 'streak2', at: 22 * 60 + 30 },
] as const;
/** A slot missed by the cron (or a device that was offline) is still sent within this many minutes. */
const GRACE_MIN = 90;

/** Local calendar day and minutes since midnight in an IANA time zone. */
export function localClock(tz: string, now = Date.now()): { day: string; minutes: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  } catch {
    return localClock('Europe/Berlin', now);
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export type ScheduleState = {
  tz: string;
  remindAt: number | null;
  streakAlerts: boolean;
  sentDaily: string | null;
  sentStreak1: string | null;
  sentStreak2: string | null;
  streak: number;
  streakDay: string | null;
};

/**
 * Which scheduled notification (if any) is due for one device right now. Nothing is sent once today's goal
 * is reached. While a streak is alive the streak alerts replace the daily reminder, so nobody gets three.
 */
export function duePush(s: ScheduleState, now = Date.now()): 'daily' | 'streak1' | 'streak2' | null {
  const { day, minutes } = localClock(s.tz, now);
  if (s.streakDay === day) return null;
  const inSlot = (at: number) => minutes >= at && minutes < at + GRACE_MIN;
  if (s.streakAlerts && s.streak > 0 && s.streakDay === addDays(day, -1)) {
    if (inSlot(STREAK_ALERTS[1].at) && s.sentStreak2 !== day) return 'streak2';
    if (inSlot(STREAK_ALERTS[0].at) && s.sentStreak1 !== day) return 'streak1';
    return null;
  }
  if (s.remindAt !== null && inSlot(s.remindAt) && s.sentDaily !== day) return 'daily';
  return null;
}

type Texts = {
  daily: [string, string];
  streak1: [string, string];
  streak2: [string, string];
  live: [string, string];
  test: [string, string];
};

/** {n} = streak days, {goal} = daily goal, {name} = teacher. */
const TEXTS: Record<UiLang, Texts> = {
  en: {
    daily: ['Time for a quick lesson 🇩🇪', 'A few questions today bring you closer to passing the test.'],
    streak1: ['🔥 Keep your {n}-day streak', 'Answer {goal} questions today so your streak keeps going.'],
    streak2: ['⏰ Your streak ends at midnight', 'Last chance to save your {n}-day streak — it takes two minutes.'],
    live: ['🎤 Live test started', '{name} started a test in class. Join now!'],
    test: ['✅ Notifications are on', 'This is how your reminders will look.'],
  },
  de: {
    daily: ['Zeit für eine kurze Lektion 🇩🇪', 'Ein paar Fragen heute bringen dich dem Test näher.'],
    streak1: ['🔥 Halte deine Serie von {n} Tagen', 'Beantworte heute {goal} Fragen, damit deine Serie weiterläuft.'],
    streak2: ['⏰ Deine Serie endet um Mitternacht', 'Letzte Chance für deine {n}-Tage-Serie — es dauert nur zwei Minuten.'],
    live: ['🎤 Live-Test gestartet', '{name} hat einen Test im Kurs gestartet. Jetzt mitmachen!'],
    test: ['✅ Benachrichtigungen sind an', 'So sehen deine Erinnerungen aus.'],
  },
  uk: {
    daily: ['Час для короткого уроку 🇩🇪', 'Кілька питань сьогодні — і ти ближче до складеного тесту.'],
    streak1: ['🔥 Збережи стрік: {n} дн.', 'Дай відповідь на {goal} питань сьогодні, щоб стрік не обірвався.'],
    streak2: ['⏰ Стрік згорить опівночі', 'Останній шанс зберегти стрік {n} дн. — це займе дві хвилини.'],
    live: ['🎤 Почався живий тест', '{name} розпочинає тест у класі. Заходь!'],
    test: ['✅ Сповіщення увімкнено', 'Ось так виглядатимуть нагадування.'],
  },
  ar: {
    daily: ['حان وقت درس قصير 🇩🇪', 'بضعة أسئلة اليوم تقرّبك من اجتياز الاختبار.'],
    streak1: ['🔥 حافظ على سلسلتك ({n} يوم)', 'أجب عن {goal} أسئلة اليوم لتستمر سلسلتك.'],
    streak2: ['⏰ تنتهي سلسلتك عند منتصف الليل', 'الفرصة الأخيرة لإنقاذ سلسلة {n} يوم — يستغرق الأمر دقيقتين.'],
    live: ['🎤 بدأ اختبار مباشر', 'بدأ {name} اختبارًا في الصف. انضم الآن!'],
    test: ['✅ الإشعارات مفعّلة', 'هكذا ستبدو تذكيراتك.'],
  },
  th: {
    daily: ['ได้เวลาบทเรียนสั้น ๆ แล้ว 🇩🇪', 'ตอบคำถามสักนิดวันนี้ ช่วยให้ใกล้สอบผ่านมากขึ้น'],
    streak1: ['🔥 รักษาสถิติ {n} วันของคุณ', 'ตอบคำถาม {goal} ข้อวันนี้เพื่อให้สถิติต่อเนื่อง'],
    streak2: ['⏰ สถิติของคุณจะหมดตอนเที่ยงคืน', 'โอกาสสุดท้ายที่จะรักษาสถิติ {n} วัน ใช้เวลาแค่สองนาที'],
    live: ['🎤 เริ่มการทดสอบสดแล้ว', '{name} เริ่มการทดสอบในชั้นเรียน เข้าร่วมเลย!'],
    test: ['✅ เปิดการแจ้งเตือนแล้ว', 'การแจ้งเตือนของคุณจะมีหน้าตาแบบนี้'],
  },
  ro: {
    daily: ['E timpul pentru o lecție scurtă 🇩🇪', 'Câteva întrebări azi te aduc mai aproape de promovarea testului.'],
    streak1: ['🔥 Păstrează seria de {n} zile', 'Răspunde azi la {goal} întrebări ca seria să continue.'],
    streak2: ['⏰ Seria ta se încheie la miezul nopții', 'Ultima șansă să salvezi seria de {n} zile — durează două minute.'],
    live: ['🎤 A început un test live', '{name} a început un test la curs. Intră acum!'],
    test: ['✅ Notificările sunt activate', 'Așa vor arăta mementourile tale.'],
  },
  es: {
    daily: ['Hora de una lección rápida 🇩🇪', 'Unas pocas preguntas hoy te acercan a aprobar el examen.'],
    streak1: ['🔥 Mantén tu racha de {n} días', 'Responde {goal} preguntas hoy para que tu racha continúe.'],
    streak2: ['⏰ Tu racha termina a medianoche', 'Última oportunidad para salvar tu racha de {n} días: son dos minutos.'],
    live: ['🎤 Ha empezado un test en vivo', '{name} ha empezado un test en clase. ¡Únete ahora!'],
    test: ['✅ Notificaciones activadas', 'Así se verán tus recordatorios.'],
  },
};

export function pushText(
  lang: string,
  kind: Exclude<PushKind, 'broadcast'>,
  vars: { n?: number; name?: string } = {},
): PushPayload {
  const t = (TEXTS[lang as UiLang] ?? TEXTS.en)[kind];
  const fill = (s: string) =>
    s.replace('{n}', String(vars.n ?? 0)).replace('{goal}', String(DAILY_GOAL)).replace('{name}', vars.name ?? '');
  // Same tag: a newer reminder replaces an older one on the lock screen instead of stacking up.
  return { title: fill(t[0]), body: fill(t[1]), tag: kind === 'live' || kind === 'test' ? kind : 'reminder', url: '/' };
}
