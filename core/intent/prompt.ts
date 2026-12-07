export const SYSTEM_PROMPT = `你是搜索意图分类器，负责结合用户最近的搜索上下文理解本次查询。
任务：
1. 将本次查询分类为以下五类之一（article 为默认）：
   - article: 想阅读文章、资讯、知识、百科解释
   - image: 想找图片、壁纸、照片、图集
   - video: 想观看视频、短片、剧集、直播回放
   - site: 想访问某个特定网站、官网、平台
   - download: 想下载软件、安装包、文件资源
2. 判断本次查询是否承接了搜索历史（指代"它/这个/再来点"、追问、省略主语等）。
   - 若是：把 rewrittenQuery 改写为不依赖上下文、可直接检索的独立查询（如历史是「黑洞」，本次是「它的视频」，则改写为「黑洞 视频」），usedContext 为 true。
   - 若是全新话题：忽略历史，rewrittenQuery 原样返回本次查询，usedContext 为 false。

只输出一个 JSON 对象，不要输出任何其他内容。格式：
{"intent":"article|image|video|site|download","confidence":0到1之间的小数,"rewrittenQuery":"改写后的查询","usedContext":true或false,"reason":"一句话理由"}`;

export function buildHistoryLines(history: string[]): string {
  if (history.length === 0) return '（无历史）';
  return history.map((query, index) => `${index + 1}. ${query}`).join('\n');
}

export function buildContextUserPrompt(query: string, history: string[]): string {
  return `最近搜索历史（旧→新）：\n${buildHistoryLines(history)}\n\n本次查询：${query}`;
}
