export const SYSTEM_PROMPT = `你是搜索意图分类器。将用户查询分类为以下五类之一：
- article: 想阅读文章、资讯、知识、百科解释（默认类别）
- image: 想找图片、壁纸、照片、图集
- video: 想观看视频、短片、剧集、直播回放
- site: 想访问某个特定网站、官网、平台
- download: 想下载软件、安装包、文件资源

只输出一个 JSON 对象，不要输出任何其他内容。格式：
{"intent":"article|image|video|site|download","confidence":0到1之间的小数,"reason":"一句话理由"}`;

export function buildUserPrompt(query: string): string {
  return `用户查询：${query}`;
}
