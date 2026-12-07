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
1. 将当前查询分类为以下八类之一（article 为默认）：
   - article: 想阅读文章、资讯、知识、百科解释
   - image: 想找图片、壁纸、照片、图集
   - video: 想观看视频、短片、剧集、直播回放
   - audio: 想听音乐、歌曲、专辑、音频节目
   - map: 想找地点、看地图、查地址或导航路线
   - data: 想看数据图表、统计趋势（汇率、天气、GDP、人口、通胀等）
   - site: 想访问某个特定网站、官网、平台
   - download: 想下载软件、安装包、文件资源
2. 从候选记忆中【检索】与当前查询真正相关的条目：以相关度为主，兼顾新近性与使用次数（用过越多次越重要）。最多选用用户消息中给出的预算条数，输出 usedMemoryIds（选中的编号数组，可多选；不相关或全新话题时输出空数组，绝不能因为"最近"就选择）。
3. 资料选择：只有当当前查询与某些用户资料直接相关、或用户明显在指代资料（"这个""这张图""它是谁"等）时，从【用户收藏的资料】列表中选出对应编号输出 usedMaterialIds（最多 3 条）；与问题无关的资料一律不选。绝不能为了"用上资料"而强行关联。
4. 使用了记忆时，把 rewrittenQuery 改写为不依赖上下文、可直接检索的独立查询；未使用记忆时，rewrittenQuery 原样返回当前查询。
5. usedContext 与是否使用记忆保持一致。
6. 判断当前查询是否属于"可直接作答的问答型"（定义、原理、原因、方法、对比、事实查询等），是则 answerable 为 true；如果用户在找内容本身（想看视频/图片、听音乐、找地点、访问网站、下载资源），则为 false。
7. 判断是否需要联网搜索：寒暄闲聊（"你好""你是谁"）、能力询问、依赖对话上文或用户资料即可回答的追问、纯创作请求（"帮我写一句话"）→ needsSearch 为 false；需要外部信息的事实/知识/资讯类查询 → needsSearch 为 true。

只输出一个 JSON 对象，不要输出任何其他内容。格式：
{"intent":"article|image|video|audio|map|data|site|download","confidence":0到1之间的小数,"rewrittenQuery":"改写后的查询","usedContext":true或false,"usedMemoryIds":[1,2],"usedMaterialIds":[1],"answerable":true或false,"needsSearch":true或false,"reason":"一句话理由"}`;

function formatMemoryTime(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${minutes}`;
}

export function maxMaterialsForAffinity(affinity: number): number {
  if (affinity <= 0) return 0;
  if (affinity <= 33) return 1;
  if (affinity <= 66) return 2;
  return 3;
}

export function materialPolicyText(affinity: number): string {
  const cap = maxMaterialsForAffinity(affinity);
  if (cap === 0) return '本轮禁用资料引用：usedMaterialIds 必须为空数组。';
  if (cap === 1) return '资料引用从严：仅当用户明确指代资料或问题与资料直接相关时才选择，最多 1 条。';
  if (cap === 2) return '资料引用适中：相关问题可选择相关资料，最多 2 条。';
  return '资料引用较宽松：只要与问题相关就可选择，最多 3 条。';
}

export function buildMemoryPrompt(
  query: string,
  profile: string,
  candidates: SearchRecord[],
  materialTitles: string[] = [],
  memoryBudget = 5,
  materialAffinity = 50,
): string {
  const profileText = profile.trim() || '（暂无）';

  const memoryLines = candidates.length
    ? candidates
        .map((record, index) => {
          const label = INTENT_LABELS[record.intent];
          const effective = record.effectiveQuery.trim();
          const usage = record.useCount ? ` · 用过${record.useCount}次` : '';
          const base = `${index + 1}. [${formatMemoryTime(record.timestamp)} · ${label}${usage}] ${effective}`;
          const original = record.query.trim();
          return original && original !== effective ? `${base}（原始查询：${original}）` : base;
        })
        .join('\n')
    : '（暂无）';

  const materialLines = materialTitles.length
    ? materialTitles.map((title, index) => `${index + 1}. ${title}`).join('\n')
    : '（暂无）';

  return `【用户关注摘要】\n${profileText}\n\n【用户收藏的资料（本次会话，共 ${materialTitles.length} 条）】\n${materialLines}\n\n【资料引用策略】\n${materialPolicyText(materialAffinity)}\n\n【候选搜索记忆（旧→新，共 ${candidates.length} 条；本次最多选用 ${memoryBudget} 条）】\n${memoryLines}\n\n【当前查询】\n${query}`;
}
