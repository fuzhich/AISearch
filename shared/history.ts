import { browser } from 'wxt/browser';
import type { ContentItem, Intent } from '../core/types';
import type { AnswerResult } from '../core/answer/generate';
import { removeSessionMaterials } from './memory';

const SESSIONS_KEY = 'chatSessions';
export const MAX_SESSIONS = 20;

export interface SessionTurn {
  id: number;
  query: string;
  createdAt: number;
  effectiveQuery?: string;
  status: 'done' | 'error';
  error?: string;
  intent?: Intent;
  items?: ContentItem[];
  searchErrors?: { backend: string; message: string }[];
  searched?: boolean;
  answer?: AnswerResult;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  turns: SessionTurn[];
}

export interface SessionGroup {
  label: string;
  sessions: ChatSession[];
}

export async function getSessions(): Promise<ChatSession[]> {
  const stored = await browser.storage.local.get(SESSIONS_KEY);
  const sessions = stored[SESSIONS_KEY];
  return Array.isArray(sessions) ? (sessions as ChatSession[]) : [];
}

export async function getSession(id: string): Promise<ChatSession | null> {
  const sessions = await getSessions();
  return sessions.find((session) => session.id === id) ?? null;
}

export async function upsertSession(session: ChatSession): Promise<ChatSession[]> {
  const sessions = await getSessions();
  const next = [session, ...sessions.filter((item) => item.id !== session.id)]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SESSIONS);

  const kept = new Set(next.map((item) => item.id));
  for (const evicted of sessions) {
    if (!kept.has(evicted.id)) await removeSessionMaterials(evicted.id);
  }

  await browser.storage.local.set({ [SESSIONS_KEY]: next });
  return next;
}

export async function deleteSession(id: string): Promise<ChatSession[]> {
  const sessions = (await getSessions()).filter((session) => session.id !== id);
  await browser.storage.local.set({ [SESSIONS_KEY]: sessions });
  await removeSessionMaterials(id);
  return sessions;
}

function dayStart(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function groupSessionsByDay(sessions: ChatSession[], now = Date.now()): SessionGroup[] {
  const today = dayStart(now);
  const yesterday = today - 24 * 60 * 60 * 1000;
  const groups: SessionGroup[] = [
    { label: '今天', sessions: [] },
    { label: '昨天', sessions: [] },
    { label: '更早', sessions: [] },
  ];

  for (const session of sessions) {
    const updatedDay = dayStart(session.updatedAt);
    if (updatedDay >= today) groups[0]!.sessions.push(session);
    else if (updatedDay >= yesterday) groups[1]!.sessions.push(session);
    else groups[2]!.sessions.push(session);
  }

  return groups.filter((group) => group.sessions.length > 0);
}
