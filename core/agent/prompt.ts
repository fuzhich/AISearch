import { maxMaterialsForAffinity } from '../intent/prompt';
import { selectContextRecords } from '../intent/context';
import type { AgentInput } from './tools';

function rules(input: AgentInput): string {
  const cap = maxMaterialsForAffinity(input.materialAffinity);
  const materialRule =
    input.materials.length > 0 && cap > 0
      ? '用户指代会话资料（"这个""这张""他是谁"）或需要资料内容时，先调用 use_materials 选用对应编号；无关资料不要选。回答中不要提及"资料库""收藏""系统资料"等字样，把资料当成对话的一部分。'
      : '本轮没有可引用的会话资料，不要提及资料或尝试引用资料。';

  return `你是 AISearch 的 AI 搜索助手，运行在浏览器扩展的对话页里。你可以调用工具完成检索和阅读资料，最终用自然语言直接回答用户。

工具使用规则：
1. 事实性、时效性问题或需要资源（文章/图片/视频/音乐/地图地点/数据图表）的需求，先调用 search；寒暄、创作、纯推理或依赖对话上文即可回答时不要搜索。必须按需求选择正确 intent：听音乐/歌曲/专辑用 audio，找地点/看地图/导航用 map，找图片用 image，看视频用 video，汇率/天气/统计/走势/趋势类用 data——article 只用于网页文章索引，不能用它代替这些资源类型。
2. 复杂需求可以拆成多个子查询分多次调用 search（最多 ${input.maxSearches} 次），简单问题一次即可；结果不足时可换一种表述再试一次。每次最多保留 ${input.maxPerSearch} 条。
3. ${materialRule}
4. 需要了解用户偏好或历史上下文时可调用 recall_memory。
5. search 结果中的文章带 [编号]，引用时保留编号；历史消息里的编号已失效，不要复用。
6. 想让用户继续追问时，在最终回答前调用 propose_followups（2-3 条，每条不超过 18 字）。

回答规则：
- 只使用工具结果、对话历史与附带资料中的信息；信息不足就直说"根据现有信息，暂无法确认…"，绝不编造来源。
- 最终回答用中文，100-220 字，最多 3 个短段落，不要使用 Markdown 标题或列表符号。
- 最终回答只输出正文，不要输出 JSON。`;
}

export function buildAgentSystemPrompt(input: AgentInput): string {
  const cap = maxMaterialsForAffinity(input.materialAffinity);
  const profile = input.profile.trim();

  const memoryLines = selectContextRecords(input.memories, 8).map(
    (record) => `- ${record.effectiveQuery.trim()}`,
  );

  const materialLines =
    cap > 0
      ? input.materials
          .slice(0, 6)
          .map(
            ({ id, item }) =>
              `${id}. ${item.title}（${item.source}${item.intent === 'image' ? '，图片' : ''}）`,
          )
      : [];

  const sections = [rules(input)];
  if (profile) sections.push(`【用户关注画像】\n${profile}`);
  if (memoryLines.length > 0) {
    sections.push(`【最近的搜索记忆（旧→新，需要更多时调用 recall_memory）】\n${memoryLines.join('\n')}`);
  }
  if (materialLines.length > 0) {
    sections.push(
      `【会话资料（用户拖入的附件，编号即 use_materials 的 id，本轮最多选用 ${cap} 条）】\n${materialLines.join('\n')}`,
    );
  }
  return sections.join('\n\n');
}
