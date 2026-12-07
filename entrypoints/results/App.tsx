import { useEffect, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import { INTENT_LABELS, type ContentItem, type IntentResult, type SearchResult } from '../../core/types';
import { buildSections } from '../../core/render/sections';
import { clearMemory } from '../../shared/memory';
import { sendMessage } from '../../shared/messaging';
import { ArticleCard } from '../../ui/ArticleCard';
import { ImageCard } from '../../ui/ImageCard';
import { VideoCard } from '../../ui/VideoCard';
import { LinkCard } from '../../ui/LinkCard';

type Stage = 'classifying' | 'searching' | 'done' | 'error';

export default function App() {
  const [query] = useState(() => new URLSearchParams(location.search).get('q')?.trim() ?? '');
  const [input, setInput] = useState(query);
  const [stage, setStage] = useState<Stage>('classifying');
  const [intentResult, setIntentResult] = useState<IntentResult | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState('');
  const [memoryCleared, setMemoryCleared] = useState(false);
  const [showContext, setShowContext] = useState(false);

  useEffect(() => {
    if (!query) {
      setError('缺少查询参数 q');
      setStage('error');
      return;
    }
    void run(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function run(q: string) {
    setStage('classifying');
    setError('');
    setIntentResult(null);
    setSearchResult(null);
    setShowContext(false);

    const classifyResponse = await sendMessage<IntentResult>({ type: 'classify', query: q });
    if (!classifyResponse.ok) {
      setError(classifyResponse.error);
      setStage('error');
      return;
    }
    const intent = classifyResponse.data;
    setIntentResult(intent);
    setStage('searching');

    const effectiveQuery = intent.rewrittenQuery?.trim() || q;
    const searchResponse = await sendMessage<SearchResult>({
      type: 'search',
      query: q,
      effectiveQuery,
      intent: intent.intent,
    });
    if (!searchResponse.ok) {
      setError(searchResponse.error);
      setStage('error');
      return;
    }
    setSearchResult(searchResponse.data);
    setStage('done');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    const url = new URL(location.href);
    url.searchParams.set('q', trimmed);
    location.href = url.toString();
  }

  function openMemory() {
    void browser.tabs.create({ url: browser.runtime.getURL('/memory.html') });
  }

  function openOptions() {
    void browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
  }

  const sections = intentResult && searchResult ? buildSections(intentResult.intent, searchResult.items) : [];
  const contextQueries = intentResult?.contextQueries ?? [];
  const usedMemoryIds = new Set(intentResult?.usedMemoryIds ?? []);

  return (
    <div className="page">
      <header className="topbar">
        <span className="brand">AISearch</span>
        <form className="search-form" onSubmit={submit}>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="输入你想找的内容…"
          />
          <button type="submit" className="primary">
            搜索
          </button>
        </form>
        <button type="button" className="link" onClick={openMemory}>
          记忆
        </button>
        <button type="button" className="link" onClick={openOptions}>
          设置
        </button>
      </header>

      <main>
        {intentResult && (
          <div className="intent-bar">
            <span>识别意图</span>
            <strong className="intent-chip">{INTENT_LABELS[intentResult.intent]}</strong>
            <span className="intent-source">
              {intentResult.source === 'llm' ? 'LLM 识别' : '规则识别'}
            </span>
            {intentResult.memoryRecorded && <span className="memory-badge">已记入记忆</span>}
            {intentResult.usedContext && intentResult.rewrittenQuery && (
              <button
                type="button"
                className="context-rewrite"
                onClick={() => setShowContext((prev) => !prev)}
                title="查看本次使用的上下文"
              >
                已结合上文：「{intentResult.rewrittenQuery}」{showContext ? '▴' : '▾'}
              </button>
            )}
            {intentResult.reason && <span className="intent-reason">{intentResult.reason}</span>}
            <span className="intent-actions">
              <button
                type="button"
                className="link"
                disabled={memoryCleared}
                onClick={() => {
                  void clearMemory().then(() => setMemoryCleared(true));
                }}
              >
                {memoryCleared ? '记忆已清除' : '清除记忆'}
              </button>
            </span>
          </div>
        )}

        {intentResult && showContext && contextQueries.length > 0 && (
          <div className="context-panel">
            <div className="context-title">
              本次候选上下文（旧→新，共 {contextQueries.length} 条；LLM 选中的标记为「本次使用」）
            </div>
            <ol className="context-list">
              {contextQueries.map((item, index) => {
                const used = usedMemoryIds.has(index + 1);
                return (
                  <li key={`${index}-${item}`} className={used ? 'used' : ''}>
                    {item}
                    {used && <span className="used-tag">本次使用</span>}
                  </li>
                );
              })}
            </ol>
            <button type="button" className="link" onClick={openMemory}>
              查看 / 修改记忆 →
            </button>
          </div>
        )}

        {(stage === 'classifying' || stage === 'searching') && (
          <div className="loading">
            <span className="spinner" />
            {stage === 'classifying' ? '正在识别搜索意图…' : '正在从各来源抓取内容…'}
          </div>
        )}

        {stage === 'error' && <div className="notice error">出错了：{error}</div>}

        {stage === 'done' && searchResult && (
          <>
            {sections.length === 0 && (
              <div className="notice">
                没有找到结果。
                {searchResult.errors.length === 0 ? ' 试试输入 demo 查看渲染效果。' : ''}
              </div>
            )}

            {sections.map((section) => (
              <section key={section.intent} className="section">
                <h2>
                  {section.title}
                  <span className="count">{section.items.length}</span>
                </h2>
                <div
                  className={
                    section.intent === 'image' ? 'image-grid' : section.intent === 'video' ? 'video-grid' : 'list'
                  }
                >
                  {section.items.map((item) => renderCard(item))}
                </div>
              </section>
            ))}

            {searchResult.errors.length > 0 && (
              <div className="source-errors">
                部分来源请求失败：
                {searchResult.errors.map((entry) => `${entry.backend}（${entry.message}）`).join('；')}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function renderCard(item: ContentItem) {
  switch (item.intent) {
    case 'article':
      return <ArticleCard key={item.id} item={item} />;
    case 'image':
      return <ImageCard key={item.id} item={item} />;
    case 'video':
      return <VideoCard key={item.id} item={item} />;
    case 'site':
    case 'download':
      return <LinkCard key={item.id} item={item} />;
  }
}
