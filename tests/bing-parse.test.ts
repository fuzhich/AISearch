import { describe, expect, it } from 'vitest';
import { parseBingResults } from '../core/search/adapters/bing';

describe('parseBingResults', () => {
  it('解析普通结果与 ck/a 跳转链接', () => {
    const target = 'https://example.com/article?id=1';
    const encoded = 'a1' + Buffer.from(target, 'utf-8').toString('base64url');
    const html = `
      <ol id="b_results">
        <li class="b_algo">
          <h2><a href="https://baike.baidu.com/item/黑洞">黑洞&#65288;汉语词汇&#65289;</a></h2>
          <div class="b_caption"><p class="b_lineclamp2">黑洞是演变到最后阶段的恒星…</p></div>
        </li>
        <li class="b_algo">
          <h2><a href="https://www.bing.com/ck/a?!&amp;&amp;p=abc&amp;u=${encoded}">重定向结果</a></h2>
          <div class="b_caption"><p>摘要 &amp; 更多内容</p></div>
        </li>
        <li class="b_algo">
          <p>缺少标题的结果应被忽略</p>
        </li>
      </ol>`;

    const items = parseBingResults(html);

    expect(items).toHaveLength(2);
    expect(items[0]!.title).toBe('黑洞（汉语词汇）');
    expect(items[0]!.url).toBe('https://baike.baidu.com/item/黑洞');
    expect(items[0]!.excerpt).toContain('恒星');
    expect(items[1]!.url).toBe(target);
    expect(items[1]!.excerpt).toBe('摘要 & 更多内容');
  });
});
