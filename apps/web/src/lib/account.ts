import { AVATAR_COLORS, AVATAR_EMOJIS } from '@lid/shared/constants';
import { localDay } from '@lid/shared/dates';
import { api } from '@/lib/api';
import { setState, type Profile } from '@/lib/store';
import { pullProgress } from '@/lib/sync';

const ADJECTIVES = [
  'Mutiger', 'Flinker', 'Kluger', 'Fröhlicher', 'Schlauer', 'Wilder', 'Stiller', 'Tapferer',
  'Schneller', 'Fleißiger', 'Lustiger', 'Weiser', 'Starker', 'Freundlicher', 'Neugieriger', 'Ruhiger',
];
const ANIMALS: [string, string][] = [
  ['Fuchs', '🦊'], ['Bär', '🐻'], ['Panda', '🐼'], ['Koala', '🐨'], ['Tiger', '🐯'], ['Löwe', '🦁'],
  ['Frosch', '🐸'], ['Affe', '🐵'], ['Hund', '🐶'], ['Kater', '🐱'], ['Hase', '🐰'], ['Hamster', '🐹'],
  ['Uhu', '🦉'], ['Adler', '🦅'], ['Pinguin', '🐧'], ['Igel', '🦔'], ['Biber', '🦫'], ['Otter', '🦦'],
  ['Delfin', '🐬'], ['Oktopus', '🐙'],
];

const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

export function randomIdentity(): { name: string; emoji: string; color: number } {
  const [animal, emoji] = pick(ANIMALS);
  return {
    name: `${pick(ADJECTIVES)} ${animal}`,
    emoji: AVATAR_EMOJIS.includes(emoji) ? emoji : pick(AVATAR_EMOJIS),
    color: Math.floor(Math.random() * AVATAR_COLORS.length),
  };
}

function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The account is generated on the device; the server only stores a hash of the secret. */
export async function createProfile(identity: { name: string; emoji: string; color: number }): Promise<Profile> {
  const profile: Profile = { id: crypto.randomUUID(), secret: randomSecret(), ...identity };
  await api.register(profile);
  addProfile(profile);
  return profile;
}

export function recoveryCode(p: Profile): string {
  return `${p.id}.${p.secret}`;
}

export async function restoreProfile(code: string): Promise<Profile> {
  const [id, secret] = code.trim().split('.');
  if (!id || !secret) throw new Error('bad code');
  const draft: Profile = { id, secret, name: '', emoji: '', color: 0 };
  const me = await api.me(draft, localDay());
  const profile: Profile = { ...draft, name: me.name, emoji: me.emoji, color: me.color };
  addProfile(profile);
  await pullProgress({ force: true });
  return profile;
}

function addProfile(profile: Profile) {
  setState((s) => ({
    ...s,
    profiles: [...s.profiles.filter((p) => p.id !== profile.id), profile],
    activeId: profile.id,
  }));
}

/** Permanently deletes the account on the server, then removes it from this device. */
export async function deleteAccount(profile: Profile) {
  await api.deleteMe(profile);
  removeProfile(profile.id);
}

export function removeProfile(id: string) {
  setState((s) => {
    const profiles = s.profiles.filter((p) => p.id !== id);
    const rest = <T,>(rec: Record<string, T>) => Object.fromEntries(Object.entries(rec).filter(([k]) => k !== id));
    return {
      ...s,
      profiles,
      activeId: s.activeId === id ? (profiles[0]?.id ?? null) : s.activeId,
      progress: rest(s.progress),
      queue: rest(s.queue),
      stats: rest(s.stats),
      cards: rest(s.cards),
      cardsDirty: rest(s.cardsDirty),
      exams: rest(s.exams),
      examQueue: rest(s.examQueue),
      vocab: rest(s.vocab),
      vocabDirty: rest(s.vocabDirty),
    };
  });
}
