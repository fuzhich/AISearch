import type { ContentItem } from '../../types';
import type { SearchBackend } from '../types';

function placeholder(text: string, from: string, to: string, width = 640, height = 400): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" fill="rgba(255,255,255,.92)" font-family="system-ui,-apple-system,sans-serif" font-size="26" text-anchor="middle" dominant-baseline="middle">${text}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DEMO_ITEMS: ContentItem[] = [
  {
    intent: 'article',
    id: 'demo-article-1',
    title: '这是一篇演示文章：意图识别把查询路由到文章类型',
    url: 'https://example.com/demo/article-1',
    source: '演示数据',
    excerpt: '文章卡片展示标题、摘要与来源。正式数据来自 Bing 网页检索，点击标题可跳转原文。',
  },
  {
    intent: 'article',
    id: 'demo-article-2',
    title: '演示文章二：多来源合并与去重后的结果',
    url: 'https://example.com/demo/article-2',
    source: '演示数据',
    excerpt: '同 URL 结果会被去重；不同来源按注册顺序合并。',
  },
  {
    intent: 'image',
    id: 'demo-image-1',
    title: '演示图片 · 珊瑚',
    url: 'https://example.com/demo/image-1',
    source: '演示数据',
    imageUrl: placeholder('图片 1', '#f97316', '#ef4444'),
  },
  {
    intent: 'image',
    id: 'demo-image-2',
    title: '演示图片 · 海蓝',
    url: 'https://example.com/demo/image-2',
    source: '演示数据',
    imageUrl: placeholder('图片 2', '#06b6d4', '#3b82f6'),
  },
  {
    intent: 'image',
    id: 'demo-image-3',
    title: '演示图片 · 青柠',
    url: 'https://example.com/demo/image-3',
    source: '演示数据',
    imageUrl: placeholder('图片 3', '#22c55e', '#0d9488'),
  },
  {
    intent: 'image',
    id: 'demo-image-4',
    title: '演示图片 · 紫罗兰',
    url: 'https://example.com/demo/image-4',
    source: '演示数据',
    imageUrl: placeholder('图片 4', '#8b5cf6', '#d946ef'),
  },
  {
    intent: 'video',
    id: 'demo-video-1',
    title: '演示视频：点击封面即可在结果页内播放',
    url: 'https://www.bilibili.com/video/BV1GJ411x7h7',
    source: '演示数据',
    provider: 'bilibili',
    embedUrl: 'https://player.bilibili.com/player.html?bvid=BV1GJ411x7h7&autoplay=0',
    coverUrl: placeholder('视频封面', '#0ea5e9', '#6366f1'),
    author: '演示频道',
    duration: '01:00',
  },
  {
    intent: 'site',
    id: 'demo-site-1',
    title: '演示网站入口：特定网站意图的直达卡片',
    url: 'https://example.com',
    source: '演示数据',
    domain: 'example.com',
  },
  {
    intent: 'download',
    id: 'demo-download-1',
    title: '演示下载项：下载资源意图的卡片样式',
    url: 'https://example.com/demo/download',
    source: '演示数据',
  },
];

export const demoBackend: SearchBackend = {
  id: 'demo',
  label: '演示数据',
  supportedIntents: ['article', 'image', 'video', 'site', 'download'],
  test: (query) => query.trim().toLowerCase() === 'demo',
  async search() {
    return DEMO_ITEMS;
  },
};
