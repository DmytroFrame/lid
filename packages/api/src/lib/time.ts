import { addDays, liveStreak } from '@lid/shared/dates';
import type { User } from '../env';

export const serverDay = () => new Date().toISOString().slice(0, 10);

/** Client calendar days are trusted only within a window around server time (all timezones + short offline periods). */
export function inDayWindow(day: string): boolean {
  const today = serverDay();
  return day >= addDays(today, -7) && day <= addDays(today, 1);
}

export const clientDay = (day: string | undefined) => (day && inDayWindow(day) ? day : serverDay());

export function publicUser(u: User, today: string) {
  return {
    id: u.id,
    name: u.name,
    emoji: u.emoji,
    color: u.color,
    total: u.total,
    wrong: u.wrong,
    streak: liveStreak(u.streak, u.streakDay, today),
    bestStreak: u.bestStreak,
    todayCount: u.today === today ? u.todayCount : 0,
    role: u.role,
  };
}
