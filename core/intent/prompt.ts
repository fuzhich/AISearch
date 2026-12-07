import { INTENT_LABELS } from '../types';
import type { SearchRecord } from './context';

/**
 * 记忆 = prompt 管理：
 *   L1 角色与规则（本常量，procedural）
 *   L2 用户关注摘要（semantic，反思产物）
 *   L3 候选搜索记忆（episodic，按编号提供，LLM 自行检索选用）
 *   L4 当前查询（working memory 的焦点，置于末尾）
 */
export const SYSTEM_PROMPT = `你是搜索意图分类器，同时负责上下文记忆的检索与使用。
你会收到三部分信息：【用户关注摘要】（长期记忆）、【候选搜索记忆】（带编号，旧→新）、【当前查询】。

规则：
1. 将当前查询分类为以下五类之一（article 为默认）：
   - article: 想阅读文章、资讯、知识、百科解释
   - image: 想找图片、壁纸、照片、图集
   - video: 想观看视频、短片、剧集、直播回放
   - site: 想访问某个特定网站、官网、平台
   - download: 想下载软件、安装包、文件资源
2. 只在与当前查询相关、且当前查询依赖上下文时（指代"它/这个"、追问、省略主语等）使用候选记忆，并输出 usedMemoryIds（选中的编号数组，可多选；未使用则输出空数组）。全新话题必须忽略全部记忆。
3. 使用了记忆时，把 rewrittenQuery 改写为不依赖上下文、可直接检索的独立查询；未使用记忆时，rewrittenQuery 原样返回当前查询。
4. usedContext 与是否使用记忆保持一致。
5. 判断当前查询是否属于"可直接作答的问答型"（定义、原理、原因、方法、对比、事实查询等），是则 answerable 为 true；如果用户在找内容本身（想看视频/图片、访问网站、下载资源），则为 false。

只输出一个 JSON 对象，不要输出任何其他内容。格式：
{"intent":"article|image|video|site|download","confidence":0到1之间的小数,"rewrittenQuery":"改写后的查询","usedContext":true或false,"usedMemoryIds":[1,2],"answerable":true或false,"reason":"一句话理由"}`;

function formatMemoryTime(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${minutes}`;
}

export function buildMemoryPrompt(
  query: string,
  profile: string,
  candidates: SearchRecord[],
  savedImageTitles: string[] = [],
): string {
  const profileText = profile.trim() || '（暂无）';

  const memoryLines = candidates.length
    ? candidates
        .map((record, index) => {
          const label = INTENT_LABELS[record.intent];
          const effective = record.effectiveQuery.trim();
          const base = `${index + 1}. [${formatMemoryTime(record.timestamp)} · ${label}] ${effective}`;
          const original = record.query.trim();
          return original && original !== effective ? `${base}（原始查询：${original}）` : base;
        })
        .join('\n')
    : '（暂无）';

  const imageLines = savedImageTitles.length
    ? savedImageTitles.map((title, index) => `${index + 1}. ${title}`).join('\n')
    : '（暂无）';

  return `【用户关注摘要】\n${profileText}\n\n【用户收进记忆的图片】\n${imageLines}\n\n【候选搜索记忆（旧→新）】\n${memoryLines}\n\n【当前查询】\n${query}`;
}
