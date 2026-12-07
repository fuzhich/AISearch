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
    intent: 'map',
    regex: /地图|导航|路线|怎么走|附近|公交|地铁|地址/,
  },
  {
    intent: 'data',
    regex: /数据|图表|统计|趋势|走势|排名|汇率|兑人民币|美元兑|gdp|国内生产总值|人口|通胀|cpi|失业率|天气|气温|温度|预报/,
  },
  {
    intent: 'audio',
    regex: /音乐|歌曲|单曲|专辑|歌单|听歌|音频|ost|bgm|\bmp3\b|\bflac\b/,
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

const QUESTION_PATTERN = /[?？]|是什么|为什么|怎么|如何|多少|哪些|哪种|区别|原理|定义|教程|介绍|解释|吗$/;
const GREETING_PATTERN = /^(你好|您好|hi|hello|嗨|在吗|你是谁|谢谢|再见|早上好|晚上好)[!！。？?\s]*$/i;

export function classifyByRules(query: string): IntentResult {
  const normalized = query.toLowerCase();
  const needsSearch = !GREETING_PATTERN.test(query.trim());

  for (const pattern of PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return { intent: pattern.intent, confidence: 0.6, source: 'rule', answerable: false, needsSearch };
    }
  }

  return {
    intent: 'article',
    confidence: 0.3,
    source: 'rule',
    reason: '未命中关键词，默认文章意图',
    answerable: QUESTION_PATTERN.test(normalized),
    needsSearch,
  };
}
