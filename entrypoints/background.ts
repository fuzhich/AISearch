import { defineBackground } from 'wxt/utils/define-background';
import type { MessageResponse, ExtensionMessage } from '../shared/messaging';
import { getSettings, type Settings } from '../shared/storage';
import {
  addMemory,
  getMemory,
  getMemoryProfile,
  getProfileUpdatedAt,
  getSessionMaterials,
  saveMemoryProfile,
  saveProfileUpdatedAt,
  touchMemories,
} from '../shared/memory';
import { INTENT_LABELS, type ContentItem, type SearchResult } from '../core/types';
import { maxMaterialsForAffinity } from '../core/intent/prompt';
import { mergeItems } from '../core/search/merge';
import { planSearches, type SearchPlan } from '../core/search/plan';
import { selectContextRecords } from '../core/intent/context';
import { classifyQuery } from '../core/intent/classifier';
import { summarizeMemory } from '../core/memory/summarize';
import { reflectProfile } from '../core/memory/reflect';
import { answerQuestion } from '../core/answer/generate';
import { searchByIntent } from '../core/search/registry';
import { runAgent, type AgentResult } from '../core/agent/run';
import { classifyByRules } from '../core/intent/rules';

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleMessage(message as ExtensionMessage)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        } satisfies MessageResponse<never>);
      });
    return true;
  });
});

async function handleMessage(message: ExtensionMessage): Promise<MessageResponse<unknown>> {
  switch (message?.type) {
    case 'agent': {
      return { ok: true, data: await handleAgent(message) };
    }
    case 'classify': {
      return { ok: true, data: await handleClassify(message.query, message.sessionId) };
    }
    case 'search': {
      return { ok: true, data: await handleSearch(message) };
    }
    case 'answer': {
      const settings = await getSettings();
      if (settings.provider === 'off' || !settings.apiKey || !settings.baseUrl || !settings.model) {
        return { ok: false, error: 'LLM 未启用' };
      }
      const profile = settings.memoryEnabled ? await getMemoryProfile() : '';
      const sessionMaterials =
        settings.memoryEnabled && message.sessionId
          ? (await getSessionMaterials(message.sessionId)).slice(0, 6)
          : [];
      const selectedIds = new Set(message.usedMaterialIds ?? []);
      const selectedMaterials =
        selectedIds.size > 0
          ? sessionMaterials.filter((_, index) => selectedIds.has(index + 1))
          : [];
      const materials = selectedMaterials.map((stored) => ({
        title: stored.item.title,
        source: stored.item.source,
        url: stored.item.url,
        excerpt: stored.item.intent === 'article' ? stored.item.excerpt : undefined,
        imageUrl:
          stored.item.intent === 'image'
            ? (stored.item.thumbnailUrl ?? stored.item.imageUrl)
            : stored.item.intent === 'video'
              ? stored.item.coverUrl
              : undefined,
      }));
      const data = await answerQuestion(settings, message.query, message.items, {
        profile,
        materials,
        history: message.history ?? [],
      });
      return { ok: true, data };
    }
    case 'reflect-memory': {
      try {
        const settings = await getSettings();
        if (
          settings.provider === 'off' ||
          !settings.apiKey ||
          !settings.baseUrl ||
          !settings.model ||
          !settings.memoryEnabled
        ) {
          return { ok: true, data: { updated: false } };
        }
        const lastUpdated = await getProfileUpdatedAt();
        if (Date.now() - lastUpdated < 30_000) {
          return { ok: true, data: { updated: false } };
        }
        const [records, currentProfile, sessionMaterials] = await Promise.all([
          getMemory(),
          getMemoryProfile(),
          message.sessionId ? getSessionMaterials(message.sessionId) : Promise.resolve([]),
        ]);
        const profile = await reflectProfile(
          settings,
          currentProfile,
          message.query,
          INTENT_LABELS[message.intent],
          records.slice(0, 5).map((record) => record.effectiveQuery),
          sessionMaterials.slice(0, 5).map((stored) => stored.item.title),
        );
        if (profile) {
          await saveMemoryProfile(profile);
          await saveProfileUpdatedAt(Date.now());
        }
        return { ok: true, data: { updated: Boolean(profile) } };
      } catch (error) {
        console.warn('[AISearch] 自动反思画像失败:', error);
        return { ok: true, data: { updated: false } };
      }
    }
    case 'summarize-memory': {
      const settings = await getSettings();
      if (settings.provider === 'off' || !settings.apiKey || !settings.baseUrl || !settings.model) {
        return { ok: false, error: '请先在设置中启用 LLM，才能生成关注点摘要' };
      }
      const profile = await summarizeMemory(settings, await getMemory());
      await saveMemoryProfile(profile);
      return { ok: true, data: { profile } };
    }
    default:
      return { ok: false, error: `未知消息类型: ${JSON.stringify(message)}` };
  }
}

async function handleSearch(message: Extract<ExtensionMessage, { type: 'search' }>) {
  const settings = await getSettings();
  const llmReady =
    settings.provider !== 'off' && settings.apiKey && settings.baseUrl && settings.model;
  const maxRounds = Math.max(1, Math.min(3, settings.searchMaxRounds || 1));
  const maxPerRound = Math.max(3, Math.min(15, settings.searchMaxPerRound || 10));

  let plan: SearchPlan = { searches: [{ query: message.effectiveQuery, limit: maxPerRound }] };
  if (settings.multiSearchEnabled && llmReady) {
    plan = await planSearches(
      settings,
      message.query,
      INTENT_LABELS[message.intent],
      maxRounds,
      maxPerRound,
    );
  }
  console.info(
    '[AISearch] 检索计划:',
    plan.searches.map((step) => `${step.query}(${step.limit})`).join(' | '),
    plan.fallbackQuery ? `| fallback: ${plan.fallbackQuery}` : '',
  );

  const errors: SearchResult['errors'] = [];
  const groups: ContentItem[][] = [];
  const executed = new Set<string>();
  let rounds = 0;

  async function runRound(query: string, limit: number) {
    if (executed.has(query) || rounds >= maxRounds) return;
    executed.add(query);
    rounds += 1;
    const result = await searchByIntent(query, message.intent);
    errors.push(...result.errors);
    groups.push(result.items.slice(0, limit));
  }

  for (const step of plan.searches) {
    if (rounds >= maxRounds) break;
    await runRound(step.query, step.limit);
  }

  if (rounds < maxRounds && plan.fallbackQuery && mergeItems(groups, 100).length < 6) {
    await runRound(plan.fallbackQuery, maxPerRound);
  }

  return {
    items: mergeItems(groups, Math.min(40, maxRounds * maxPerRound)),
    errors,
  };
}

async function handleClassify(query: string, sessionId?: string) {
  const settings = await getSettings();

  const records = settings.memoryEnabled ? await getMemory() : [];
  const candidates = selectContextRecords(records, 30);
  const profile = settings.memoryEnabled ? await getMemoryProfile() : '';
  const sessionMaterials =
    settings.memoryEnabled && sessionId ? (await getSessionMaterials(sessionId)).slice(0, 6) : [];
  const materials = sessionMaterials.map((stored) => `${stored.item.title}（${stored.item.source}）`);

  const result = await classifyQuery(query, settings, {
    profile,
    candidates,
    materials,
    budget: settings.contextWindow,
    materialAffinity: settings.materialAffinity ?? 50,
  });

  const materialCap = maxMaterialsForAffinity(settings.materialAffinity ?? 50);
  if (materialCap === 0) {
    result.usedMaterialIds = undefined;
  } else if (result.usedMaterialIds && result.usedMaterialIds.length > 0) {
    const selectedMaterialIds = result.usedMaterialIds
      .filter((id) => id >= 1 && id <= sessionMaterials.length)
      .slice(0, materialCap);
    result.usedMaterialIds =
      selectedMaterialIds.length > 0 ? selectedMaterialIds : undefined;
  }

  if (settings.memoryEnabled && result.usedMemoryIds && result.usedMemoryIds.length > 0) {
    const selected = result.usedMemoryIds
      .filter((id) => id >= 1 && id <= candidates.length)
      .slice(0, settings.contextWindow);
    if (selected.length > 0) {
      result.usedMemoryIds = selected;
      await touchMemories(selected.map((id) => candidates[id - 1]!.timestamp));
    } else {
      result.usedMemoryIds = undefined;
      result.usedContext = false;
    }
  }

  let memoryRecorded = false;
  if (settings.memoryEnabled && result.needsSearch !== false && !/^demo$/i.test(query.trim())) {
    const created = await addMemory({
      query,
      effectiveQuery: result.rewrittenQuery?.trim() || query,
      intent: result.intent,
      timestamp: Date.now(),
    });
    memoryRecorded = true;
    console.info('[AISearch] 搜索已记入记忆:', { query, created });
  }

  return {
    ...result,
    contextQueries: candidates.map((record) => record.effectiveQuery.trim()),
    memoryRecorded,
  };
}

async function handleAgent(
  message: Extract<ExtensionMessage, { type: 'agent' }>,
): Promise<AgentResult> {
  const settings = await getSettings();
  const llmReady =
    settings.provider !== 'off' && settings.apiKey && settings.baseUrl && settings.model;
  const isDemo = /^demo$/i.test(message.query.trim());
  if (!llmReady || isDemo) return runFallbackAgent(settings, message);

  try {
    const [profile, records, sessionMaterials] = await Promise.all([
      settings.memoryEnabled ? getMemoryProfile() : Promise.resolve(''),
      settings.memoryEnabled ? getMemory() : Promise.resolve([]),
      message.sessionId ? getSessionMaterials(message.sessionId) : Promise.resolve([]),
    ]);
    const maxSearches = Math.max(
      1,
      Math.min(3, settings.multiSearchEnabled === false ? 1 : settings.searchMaxRounds || 1),
    );
    const maxPerSearch = Math.max(3, Math.min(15, settings.searchMaxPerRound || 10));

    const { result, touchedMemoryTimestamps } = await runAgent(settings, {
      query: message.query,
      history: message.history ?? [],
      profile,
      memories: records,
      materials: sessionMaterials
        .slice(0, 6)
        .map((stored, index) => ({ id: index + 1, item: stored.item })),
      contextWindow: settings.contextWindow,
      materialAffinity: settings.materialAffinity ?? 50,
      maxSearches,
      maxPerSearch,
      maxTotalItems: 40,
    });

    if (touchedMemoryTimestamps.length > 0) {
      await touchMemories(touchedMemoryTimestamps);
    }
    if (settings.memoryEnabled && result.searched) {
      const created = await addMemory({
        query: message.query,
        effectiveQuery: result.effectiveQuery,
        intent: result.intent,
        timestamp: Date.now(),
      });
      result.memoryRecorded = true;
      console.info('[AISearch] agent 搜索已记入记忆:', { query: message.query, created });
    }
    return result;
  } catch (error) {
    console.warn('[AISearch] AI agent 运行失败，回退普通检索:', error);
    const fallback = await runFallbackAgent(settings, message);
    if (fallback.searched) {
      fallback.searchErrors = [
        ...fallback.searchErrors,
        { backend: 'AI', message: 'AI 处理失败，已回退普通检索' },
      ];
    }
    return fallback;
  }
}

/** 无 LLM / demo / agent 失败时的规则检索兜底 */
async function runFallbackAgent(
  settings: Settings,
  message: Extract<ExtensionMessage, { type: 'agent' }>,
): Promise<AgentResult> {
  const ruleResult = classifyByRules(message.query);
  const needsSearch = ruleResult.needsSearch !== false;
  let items: ContentItem[] = [];
  let searchErrors: SearchResult['errors'] = [];
  let memoryRecorded = false;

  if (needsSearch) {
    const search = await searchByIntent(message.query, ruleResult.intent);
    items = search.items;
    searchErrors = search.errors;
    if (settings.memoryEnabled && !/^demo$/i.test(message.query.trim())) {
      await addMemory({
        query: message.query,
        effectiveQuery: message.query,
        intent: ruleResult.intent,
        timestamp: Date.now(),
      });
      memoryRecorded = true;
    }
  }

  return {
    intent: ruleResult.intent,
    effectiveQuery: message.query,
    searched: needsSearch,
    items,
    searchErrors,
    memoryRecorded,
  };
}
