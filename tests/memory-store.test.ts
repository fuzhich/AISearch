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
  addMemory,
  addSessionMaterial,
  clearMemory,
  deleteSessionMaterial,
  deleteMemory,
  getMemory,
  getMemoryProfile,
  getSessionMaterials,
  saveMemoryProfile,
  touchMemories,
  updateMemory,
} from '../shared/memory';
import type { ContentItem } from '../core/types';
import type { SearchRecord } from '../core/intent/context';

function record(effectiveQuery: string, timestamp: number, query = effectiveQuery): SearchRecord {
  return { query, effectiveQuery, intent: 'article', timestamp };
}

beforeEach(async () => {
  await clearMemory();
  await saveMemoryProfile('');
});

describe('记忆存储', () => {
  it('新增记忆按新→旧排序', async () => {
    expect(await addMemory(record('黑洞', 1000))).toBe(true);
    expect(await addMemory(record('猫咪', 2000))).toBe(true);
    const records = await getMemory();
    expect(records.map((item) => item.query)).toEqual(['猫咪', '黑洞']);
  });

  it('15 秒内相同查询去重', async () => {
    await addMemory(record('黑洞', 1_000_000));
    const created = await addMemory(record('黑洞', 1_010_000));
    expect(created).toBe(false);
    expect(await getMemory()).toHaveLength(1);
  });

  it('超出 15 秒的相同查询保留', async () => {
    await addMemory(record('黑洞', 1_000_000));
    await addMemory(record('黑洞', 1_016_000));
    expect(await getMemory()).toHaveLength(2);
  });

  it('最多保存 30 条', async () => {
    for (let index = 0; index < 35; index += 1) {
      await addMemory(record(`查询${index}`, 2_000_000 + index * 60_000));
    }
    const records = await getMemory();
    expect(records).toHaveLength(30);
    expect(records[0]!.query).toBe('查询34');
  });

  it('更新与删除记忆', async () => {
    await addMemory(record('黑洞', 3000, '黑洞 图片'));
    await updateMemory(3000, { effectiveQuery: '黑洞 高清图片', intent: 'image' });
    const [updated] = await getMemory();
    expect(updated).toMatchObject({ effectiveQuery: '黑洞 高清图片', intent: 'image' });
    await deleteMemory(3000);
    expect(await getMemory()).toHaveLength(0);
  });

  it('用户关注摘要可保存与读取', async () => {
    await saveMemoryProfile('- 关注黑洞科普');
    expect(await getMemoryProfile()).toBe('- 关注黑洞科普');
  });

  it('记忆被选用时累计使用次数', async () => {
    await addMemory(record('黑洞', 7000));
    await touchMemories([7000]);
    await touchMemories([7000]);
    const [stored] = await getMemory();
    expect(stored!.useCount).toBe(2);
    expect(typeof stored!.lastUsedAt).toBe('number');
  });
});

describe('会话资料库', () => {
  const articleItem: ContentItem = {
    intent: 'article',
    id: 'a1',
    title: '黑洞_百科',
    url: 'https://example.com/blackhole',
    source: 'Bing',
  };

  it('新增资料并按 URL+意图去重', async () => {
    const first = await addSessionMaterial('s1', articleItem);
    expect(first.created).toBe(true);
    const second = await addSessionMaterial('s1', articleItem);
    expect(second.created).toBe(false);
    const stored = await getSessionMaterials('s1');
    expect(stored).toHaveLength(1);
    expect(stored[0]!.item.title).toBe('黑洞_百科');
  });

  it('资料按会话隔离', async () => {
    await addSessionMaterial('s1', articleItem);
    expect(await getSessionMaterials('s2')).toHaveLength(0);
    expect(await getSessionMaterials('s1')).toHaveLength(1);

    const other: ContentItem = { ...articleItem, id: 'a2', url: 'https://example.com/other' };
    await addSessionMaterial('s2', other);
    expect(await getSessionMaterials('s1')).toHaveLength(1);
    expect(await getSessionMaterials('s2')).toHaveLength(1);
  });

  it('删除单条资料', async () => {
    const { material: created } = await addSessionMaterial('s1', articleItem);
    await deleteSessionMaterial('s1', created.id);
    expect(await getSessionMaterials('s1')).toHaveLength(0);
  });

  it('清空记忆同时清除搜索记录与资料', async () => {
    await addMemory(record('黑洞', 9000));
    await addSessionMaterial('s1', articleItem);
    await clearMemory();
    expect(await getMemory()).toHaveLength(0);
    expect(await getSessionMaterials('s1')).toHaveLength(0);
  });
});
