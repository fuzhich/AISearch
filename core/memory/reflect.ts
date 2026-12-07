import { z } from 'zod';
import type { Settings } from '../../shared/storage';
import { chatCompletion } from '../llm/chat';
import { stripCodeFence } from '../intent/schema';

export const PROFILE_SYSTEM_PROMPT = `你是用户画像维护器，负责小步更新"用户关注画像"。
规则：
1. 画像必须是条目化列表，每行以「- 」开头，共 3-8 行，每行只描述一个主题或偏好。
2. 采用最小改动：本次搜索与某个条目相关时新增或微调该条目；明显无关时保留原样；只删除已明显过时的条目。不要整篇重写。
3. 不要编造用户没有表现出的兴趣。
只输出 JSON：{"profile":"更新后的完整画像文本（每行以 - 开头）"}`;

const profileSchema = z.object({ profile: z.string() });

export function buildProfileUpdatePrompt(
  currentProfile: string,
  query: string,
  intentLabel: string,
  recentQueries: string[],
  materialTitles: string[],
): string {
  const profile = currentProfile.trim() || '（暂无）';
  const recent = recentQueries
    .slice(0, 5)
    .map((item) => `- ${item}`)
    .join('\n') || '（无）';
  const materials = materialTitles
    .slice(0, 5)
    .map((title) => `- ${title}`)
    .join('\n') || '（无）';
  return `【当前用户关注画像】\n${profile}\n\n【最新一次搜索】\n查询：${query}\n意图：${intentLabel}\n\n【最近搜索】\n${recent}\n\n【用户收藏的资料】\n${materials}`;
}

export function parseProfileUpdate(raw: string): string {
  const parsed = profileSchema.parse(JSON.parse(stripCodeFence(raw)));
  return parsed.profile
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8)
    .join('\n');
}

export async function reflectProfile(
  settings: Settings,
  currentProfile: string,
  query: string,
  intentLabel: string,
  recentQueries: string[],
  materialTitles: string[],
): Promise<string> {
  const content = await chatCompletion(
    settings,
    [
      { role: 'system', content: PROFILE_SYSTEM_PROMPT },
      {
        role: 'user',
        content: buildProfileUpdatePrompt(currentProfile, query, intentLabel, recentQueries, materialTitles),
      },
    ],
    500,
  );
  return parseProfileUpdate(content);
}
