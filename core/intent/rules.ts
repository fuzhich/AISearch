import type { Intent, IntentResult } from '../types';

const PATTERNS: { intent: Intent; regex: RegExp }[] = [
  {
    intent: 'download',
    regex: /下载|安装包|客户端|破解|网盘|种子|磁力|\b(exe|apk|dmg|msi)\b/,
  },
  {
    intent: 'site',
    regex: /官网|官方网站|网址|网页版|登录入口|site:\s*\S+/,
  },
  {
    intent: 'video',
    regex: /视频|播放|短片|电影|纪录片|番剧|直播|bilibili|b站|抖音|youtube|mv\b/,
  },
  {
    intent: 'image',
    regex: /图片|壁纸|头像|照片|图集|配图|插画|截图|png|jpe?g|gif/,
  },
];

export function classifyByRules(query: string): IntentResult {
  const normalized = query.toLowerCase();
  for (const pattern of PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return { intent: pattern.intent, confidence: 0.6, source: 'rule' };
    }
  }
  return { intent: 'article', confidence: 0.3, source: 'rule', reason: '未命中关键词，默认文章意图' };
}
