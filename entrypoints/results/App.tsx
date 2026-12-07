import { useEffect, useRef, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import { INTENT_LABELS, type ContentItem, type IntentResult, type SearchResult } from '../../core/types';
import type { AnswerResult } from '../../core/answer/generate';
import { buildSections } from '../../core/render/sections';
import { clearMemory } from '../../shared/memory';
import { sendMessage } from '../../shared/messaging';
import { AIAnswerCard } from '../../ui/AIAnswerCard';
import { MemoryChat } from '../../ui/MemoryChat';
import { MemoryMuncher } from '../../ui/MemoryMuncher';
import { ArticleCard } from '../../ui/ArticleCard';
import { ImageCard } from '../../ui/ImageCard';
import { VideoCard } from '../../ui/VideoCard';
import { LinkCard } from '../../ui/LinkCard';

type Stage = 'idle' | 'classifying' | 'searching' | 'done' | 'error';
type Panel = 'memory' | 'settings' | null;

const initialParams = new URLSearchParams(location.search);
const initialQuery = initialParams.get('q')?.trim() ?? '';
const initialPanelParam = initialParams.get('panel');
const initialPanel: Panel =
  initialPanelParam === 'memory' || initialPanelParam === 'settings' ? initialPanelParam : null;

export default function App() {
  const [query, setQuery] = useState(initialQuery);
  const [input, setInput] = useState(initialQuery);
  const [stage, setStage] = useState<Stage>(initialQuery ? 'classifying' : 'idle');
  const [intentResult, setIntentResult] = useState<IntentResult | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState('');
  const [memoryCleared, setMemoryCleared] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [memoryVersion, setMemoryVersion] = useState(0);
  const [answer, setAnswer] = useState<AnswerResult | null>(null);
  const [answerLoading, setAnswerLoading] = useState(false);
  const runId = useRef(0);

  useEffect(() => {
    if (!query) return;
    void run(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function run(q: string) {
    const id = ++runId.current;
    setStage('classifying');
    setError('');
    setIntentResult(null);
    setSearchResult(null);
    setShowContext(false);
    setAnswer(null);
    setAnswerLoading(false);

    const classifyResponse = await sendMessage<IntentResult>({ type: 'classify', query: q });
    if (id !== runId.current) return;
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
    if (id !== runId.current) return;
    if (!searchResponse.ok) {
      setError(searchResponse.error);
      setStage('error');
      return;
    }
    setSearchResult(searchResponse.data);
    setStage('done');
    setMemoryVersion((version) => version + 1);

    if (intent.answerable && q.trim().toLowerCase() !== 'demo') {
      setAnswerLoading(true);
      const answerResponse = await sendMessage<AnswerResult>({
        type: 'answer',
        query: q,
        intent: intent.intent,
        items: searchResponse.data.items,
      });
      if (id !== runId.current) return;
      setAnswerLoading(false);
      if (answerResponse.ok) setAnswer(answerResponse.data);
    }
  }

  function doSearch(rawQuery: string) {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    setInput(trimmed);
    const url = new URL(location.href);
    url.searchParams.set('q', trimmed);
    history.replaceState(null, '', url.toString());
    if (trimmed === query) {
      void run(trimmed);
    } else {
      setQuery(trimmed);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    doSearch(input);
  }

  function selectPanel(next: Panel) {
    setPanel(next);
    const url = new URL(location.href);
    if (next) url.searchParams.set('panel', next);
    else url.searchParams.delete('panel');
    history.replaceState(null, '', url.toString());
  }

  function handleCite(index: number) {
    const source = answer?.sources[index - 1];
    if (!source || !searchResult) return;
    const item = searchResult.items.find((entry) => entry.intent === 'article' && entry.url === source.url);
    if (!item) return;
    const element = document.getElementById(`result-${item.id}`);
    if (!element) return;
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    element.classList.add('flash');
    window.setTimeout(() => element.classList.remove('flash'), 1600);
  }

  const sections = intentResult && searchResult ? buildSections(intentResult.intent, searchResult.items) : [];
  const contextQueries = intentResult?.contextQueries ?? [];
  const usedMemoryIds = new Set(intentResult?.usedMemoryIds ?? []);

  return (
    <div className={`workspace ${panel ? 'with-pane' : ''}`}>
      <div className="results-col">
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
          <button
            type="button"
            className={`link ${panel === 'memory' ? 'active' : ''}`}
            onClick={() => selectPanel(panel === 'memory' ? null : 'memory')}
          >
            记忆
          </button>
          <button
            type="button"
            className={`link ${panel === 'settings' ? 'active' : ''}`}
            onClick={() => selectPanel(panel === 'settings' ? null : 'settings')}
          >
            设置
          </button>
        </header>

        <main>
          {stage === 'idle' && (
            <div className="welcome">
              <h1>开始搜索</h1>
              <p>
                输入任意内容：AISearch 会识别意图并统一渲染结果；问答型问题会在顶部直接给出 AI
                回答。每次搜索都会自动记入 AI 记忆。
              </p>
            </div>
          )}

          {(answerLoading || answer) && (
            <AIAnswerCard
              loading={answerLoading}
              result={answer}
              onFollowUp={doSearch}
              onCite={handleCite}
            />
          )}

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
                    void clearMemory().then(() => {
                      setMemoryCleared(true);
                      setMemoryVersion((version) => version + 1);
                    });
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
              <button type="button" className="link" onClick={() => selectPanel('memory')}>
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
                      section.intent === 'image'
                        ? 'image-grid'
                        : section.intent === 'video'
                          ? 'video-grid'
                          : 'list'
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

      <MemoryMuncher
        onActivate={() => selectPanel(panel === 'memory' ? null : 'memory')}
        onSaved={() => setMemoryVersion((version) => version + 1)}
      />

      {panel && (
        <aside className="side-pane">
          <div className="pane-head">
            <span className="pane-title">{panel === 'memory' ? 'AI 记忆' : '设置'}</span>
            <button type="button" className="pane-close" onClick={() => selectPanel(null)}>
              ✕
            </button>
          </div>
          {panel === 'memory' ? (
            <div className="pane-body">
              <MemoryChat
                refreshToken={memoryVersion}
                searching={stage === 'classifying' || stage === 'searching'}
                onSearch={doSearch}
              />
            </div>
          ) : (
            <iframe className="pane-iframe" src={browser.runtime.getURL('/options.html')} title="AISearch 设置" />
          )}
        </aside>
      )}
    </div>
  );
}

function renderCard(item: ContentItem) {
  const anchorId = `result-${item.id}`;
  switch (item.intent) {
    case 'article':
      return <ArticleCard key={item.id} id={anchorId} item={item} />;
    case 'image':
      return <ImageCard key={item.id} id={anchorId} item={item} />;
    case 'video':
      return <VideoCard key={item.id} id={anchorId} item={item} />;
    case 'site':
    case 'download':
      return <LinkCard key={item.id} id={anchorId} item={item} />;
  }
}
