import { describe, expect, it } from 'vitest';
import { computeMixinKey, signWbiParams } from '../core/search/adapters/bilibili';

const MIXIN_KEY = 'ea1db124af3c7062474693fa704f4ff8';

describe('B站 WBI 签名', () => {
  it('mixin key 与官方示例一致', () => {
    expect(
      computeMixinKey('7cd084941338484aae1ad9425b84077c', '4932caff0ff746eab6f01bf08b70ac45'),
    ).toBe(MIXIN_KEY);
  });

  it('签名包含 wts 与 32 位 w_rid，同样输入结果稳定', () => {
    const params = { search_type: 'video', keyword: '猫咪', page: 1 };
    const first = signWbiParams(params, MIXIN_KEY, 1700000000);
    const second = signWbiParams(params, MIXIN_KEY, 1700000000);
    expect(first.get('wts')).toBe('1700000000');
    expect(first.get('w_rid')).toMatch(/^[0-9a-f]{32}$/);
    expect(first.toString()).toBe(second.toString());
  });

  it('不同的 wts 产生不同签名', () => {
    const a = signWbiParams({ keyword: '猫' }, MIXIN_KEY, 1000).get('w_rid');
    const b = signWbiParams({ keyword: '猫' }, MIXIN_KEY, 1001).get('w_rid');
    expect(a).not.toBe(b);
  });
});
