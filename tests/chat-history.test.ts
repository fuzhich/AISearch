import { beforeEach, describe, expect, it, vi } from 'vitest';

const { store } = vi.hoisted(() => ({ store: {} as Record<string, unknown> }));

vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string | string[]) => {
          const keys = Array.isArray(key) ? key : [key];
          const result: Record<string, unknown> = {};
          for (const item of keys) {
            if (item in store) result[item] = store[item];
          }
          return result;
        },
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        remove: async (key: string | string[]) => {
          const keys = Array.isArray(key) ? key : [key];
          for (const item of keys) delete store[item];
        },
      },
    },
  },
}));

import {
  deleteSession,
  getSession,
  getSessions,
  groupSessionsByDay,
  MAX_SESSIONS,
  upsertSession,
  type ChatSession,
} from '../shared/history';

function makeSession(id: string, updatedAt: number): ChatSession {
  return {
    id,
    title: `对话${id}`,
    createdAt: updatedAt,
    updatedAt,
    turns: [{ id: 1, query: '黑洞', createdAt: updatedAt, status: 'done' }],
  };
}

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
});

describe('会话历史存储', () => {
  it('新增会话置顶，更新已有会话', async () => {
    await upsertSession(makeSession('a', 1000));
    await upsertSession(makeSession('b', 2000));
    let sessions = await getSessions();
    expect(sessions.map((session) => session.id)).toEqual(['b', 'a']);

    const updated = makeSession('a', 3000);
    updated.title = '黑洞对话';
    await upsertSession(updated);
    sessions = await getSessions();
    expect(sessions.map((session) => session.id)).toEqual(['a', 'b']);
    expect((await getSession('a'))?.title).toBe('黑洞对话');
  });

  it(`最多保留 ${MAX_SESSIONS} 个会话`, async () => {
    for (let index = 0; index < MAX_SESSIONS + 5; index += 1) {
      await upsertSession(makeSession(`s${index}`, 1000 + index));
    }
    const sessions = await getSessions();
    expect(sessions).toHaveLength(MAX_SESSIONS);
    expect(sessions[0]!.id).toBe(`s${MAX_SESSIONS + 4}`);
  });

  it('单个会话不限制条目数', async () => {
    const turns = Array.from({ length: 40 }, (_, index) => ({
      id: index + 1,
      query: `问题${index}`,
      createdAt: 1000 + index,
      status: 'done' as const,
    }));
    await upsertSession({
      id: 'long',
      title: '长对话',
      createdAt: 1000,
      updatedAt: 2000,
      turns,
    });
    expect((await getSession('long'))?.turns).toHaveLength(40);
  });

  it('删除会话', async () => {
    await upsertSession(makeSession('a', 1000));
    await upsertSession(makeSession('b', 2000));
    await deleteSession('a');
    expect((await getSessions()).map((session) => session.id)).toEqual(['b']);
  });
});

describe('groupSessionsByDay', () => {
  it('按今天 / 昨天 / 更早分组', () => {
    const now = new Date(2026, 11, 7, 15, 0, 0).getTime();
    const today = new Date(2026, 11, 7, 10, 0, 0).getTime();
    const yesterday = new Date(2026, 11, 6, 10, 0, 0).getTime();
    const older = new Date(2026, 11, 1, 10, 0, 0).getTime();

    const groups = groupSessionsByDay(
      [makeSession('t', today), makeSession('y', yesterday), makeSession('o', older)],
      now,
    );
    expect(groups.map((group) => group.label)).toEqual(['今天', '昨天', '更早']);
    expect(groups[0]!.sessions[0]!.id).toBe('t');
    expect(groups[2]!.sessions[0]!.id).toBe('o');
  });
});
