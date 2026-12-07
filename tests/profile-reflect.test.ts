import { describe, expect, it } from 'vitest';
import { buildProfileUpdatePrompt, parseProfileUpdate } from '../core/memory/reflect';

describe('buildProfileUpdatePrompt', () => {
  it('包含画像、最新搜索、最近搜索与资料', () => {
    const prompt = buildProfileUpdatePrompt(
      '- 关注天文',
      '黑洞有多大',
      '文章',
      ['黑洞', '黑洞视频'],
      ['黑洞_百科'],
    );
    expect(prompt).toContain('【当前用户关注画像】');
    expect(prompt).toContain('- 关注天文');
    expect(prompt).toContain('查询：黑洞有多大');
    expect(prompt).toContain('意图：文章');
    expect(prompt).toContain('- 黑洞_百科');
  });
});

describe('parseProfileUpdate', () => {
  it('解析代码围栏并规范化为条目列表', () => {
    const profile = parseProfileUpdate('```json\n{"profile":"- 关注天文\\n- 喜欢科普视频"}\n```');
    expect(profile).toBe('- 关注天文\n- 喜欢科普视频');
  });

  it('限制最多 8 行', () => {
    const lines = Array.from({ length: 12 }, (_, index) => `- 主题${index}`).join('\n');
    const profile = parseProfileUpdate(JSON.stringify({ profile: lines }));
    expect(profile.split('\n')).toHaveLength(8);
  });

  it('缺少 profile 字段抛错', () => {
    expect(() => parseProfileUpdate('{"foo":"bar"}')).toThrow();
  });
});
