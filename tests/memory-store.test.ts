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
  addImageMemory,
  addMemory,
  clearMemory,
  deleteImageMemory,
  deleteMemory,
  getImageMemories,
  getMemory,
  getMemoryProfile,
  saveMemoryProfile,
  updateMemory,
} from '../shared/memory';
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
});

describe('图片记忆', () => {
  const payload = {
    imageUrl: 'https://example.com/cat.jpg',
    pageUrl: 'https://example.com/cat',
    title: '猫猫',
    source: 'Bing 图片',
  };

  it('新增图片记忆并按图片 URL 去重', async () => {
    const first = await addImageMemory(payload);
    expect(first.created).toBe(true);
    const second = await addImageMemory(payload);
    expect(second.created).toBe(false);
    const images = await getImageMemories();
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ title: '猫猫', source: 'Bing 图片' });
  });

  it('删除单条图片记忆', async () => {
    const { memory } = await addImageMemory(payload);
    await deleteImageMemory(memory.id);
    expect(await getImageMemories()).toHaveLength(0);
  });

  it('清空记忆同时清除搜索记录与图片', async () => {
    await addMemory(record('黑洞', 9000));
    await addImageMemory(payload);
    await clearMemory();
    expect(await getMemory()).toHaveLength(0);
    expect(await getImageMemories()).toHaveLength(0);
  });
});
