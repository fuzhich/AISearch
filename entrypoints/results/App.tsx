import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { browser } from 'wxt/browser';
import { INTENT_LABELS, type ContentItem, type Intent, type SearchResult } from '../../core/types';
import type { AnswerResult } from '../../core/answer/generate';
import type { AgentResult } from '../../core/agent/run';
import { buildSections } from '../../core/render/sections';
import {
  addSessionMaterial,
  deleteSessionMaterial,
  getSessionMaterials,
  type StoredMaterial,
} from '../../shared/memory';
import { sendMessage } from '../../shared/messaging';
import {
  deleteSession,
  getSession,
  getSessions,
  groupSessionsByDay,
  upsertSession,
  type ChatSession,
  type SessionTurn,
} from '../../shared/history';
import { readDroppedItem } from '../../ui/drag';
import { AIAnswerCard } from '../../ui/AIAnswerCard';
import { WebViewer } from '../../ui/WebViewer';
import { ArticleCard } from '../../ui/ArticleCard';
import { ImageCard } from '../../ui/ImageCard';
import { VideoCard } from '../../ui/VideoCard';
import { AudioCard } from '../../ui/AudioCard';
import { MapCard } from '../../ui/MapCard';
import { DataCard } from '../../ui/DataCard';
import { LinkCard } from '../../ui/LinkCard';

type Panel = 'settings' | null;

interface Turn {
  id: number;
  query: string;
  createdAt: number;
  effectiveQuery?: string;
  status: 'loading' | 'done' | 'error';
  error?: string;
  intent?: Intent;
  items?: ContentItem[];
  searchErrors?: SearchResult['errors'];
  searched?: boolean;
  answer?: AnswerResult;
  answerLoading: boolean;
}

type FeedEvent =
  | { kind: 'turn'; key: string; time: number; turn: Turn }
  | { kind: 'material'; key: string; time: number; material: StoredMaterial };

const initialParams = new URLSearchParams(location.search);
const initialQuery = initialParams.get('q')?.trim() ?? '';
const initialPanel: Panel = initialParams.get('panel') === 'settings' ? 'settings' : null;

export default function App() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [materials, setMaterials] = useState<StoredMaterial[]>([]);
  const [input, setInput] = useState('');
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [dropActive, setDropActive] = useState(false);
  const [toast, setToast] = useState('');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ContentItem | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const centerScrollRef = useRef(0);
  const turnSeq = useRef(0);
  const startedRef = useRef(false);
  const turnRefs = useRef(new Map<number, HTMLDivElement>());
  const inputRef = useRef<HTMLInputElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLElement>(null);
  const dragDepth = useRef(0);
  const doneScrolledRef = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const sessionIdRef = useRef<string | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void (async () => {
      setSessions(await getSessions());
      const sessionParam = initialParams.get('session');
      if (sessionParam) {
        const session = await getSession(sessionParam);
        if (session) {
          loadSessionData(session);
          return;
        }
      }
      if (initialQuery) void ask(initialQuery);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sessionId = sessionIdRef.current;
    if (!sessionId || turns.length === 0) return;

    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void (async () => {
        const existing = await getSession(sessionId);
        const snapshots: SessionTurn[] = turns
          .filter((turn) => turn.status !== 'loading')
          .map((turn) => ({
            id: turn.id,
            query: turn.query,
            createdAt: turn.createdAt,
            effectiveQuery: turn.effectiveQuery,
            status: turn.status as 'done' | 'error',
            error: turn.error,
            intent: turn.intent,
            items: turn.query.toLowerCase() === 'demo' ? [] : turn.items?.slice(0, 8),
            searchErrors: turn.searchErrors,
            searched: turn.searched,
            answer: turn.answer,
          }));
        if (snapshots.length === 0) return;

        const session: ChatSession = {
          id: sessionId,
          title: (turns[0]?.query ?? '未命名对话').slice(0, 30),
          createdAt: existing?.createdAt ?? turns[0]?.createdAt ?? Date.now(),
          updatedAt: Date.now(),
          turns: snapshots,
        };
        setSessions(await upsertSession(session));
      })();
    }, 400);

    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns]);

  useEffect(() => {
    const listener = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const change = changes['sessionMaterials'];
      if (!change) return;
      const sessionId = sessionIdRef.current;
      if (!sessionId) {
        setMaterials([]);
        return;
      }
      const map = change.newValue as Record<string, StoredMaterial[]> | undefined;
      setMaterials(map && Array.isArray(map[sessionId]) ? map[sessionId]! : []);
    };
    browser.storage.onChanged.addListener(listener);
    const timer = toastTimer;
    return () => {
      browser.storage.onChanged.removeListener(listener);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const sessionId = currentSessionId;
    if (!sessionId) {
      setMaterials([]);
      return;
    }
    void getSessionMaterials(sessionId).then(setMaterials);
  }, [currentSessionId]);

  useEffect(() => {
    if (turns.length === 0 && materials.length === 0) return;
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
  }, [turns, materials]);

  useEffect(() => {
    const latest = turns[turns.length - 1];
    if (!latest) return;
    if (latest.status === 'loading') {
      centerRef.current?.scrollTo({ top: centerRef.current.scrollHeight, behavior: 'smooth' });
      return;
    }
    if (latest.status === 'done' && doneScrolledRef.current !== latest.id) {
      doneScrolledRef.current = latest.id;
      const element = turnRefs.current.get(latest.id);
      requestAnimationFrame(() => {
        element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [turns]);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }

  function updateTurn(id: number, patch: Partial<Turn>) {
    setTurns((prev) => prev.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)));
  }

  async function ask(rawQuery: string) {
    const query = rawQuery.trim();
    if (!query) return;

    setInput('');
    inputRef.current?.focus();
    let sessionId = sessionIdRef.current;
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionIdRef.current = sessionId;
      setCurrentSessionId(sessionId);
    }
    const url = new URL(location.href);
    url.searchParams.set('q', query);
    url.searchParams.set('session', sessionId);
    history.replaceState(null, '', url.toString());

    const answerHistory = turns
      .filter((turn) => turn.answer)
      .slice(-3)
      .map((turn) => ({ query: turn.query, answer: turn.answer!.answer }));

    const id = ++turnSeq.current;
    setTurns((prev) => [
      ...prev,
      { id, query, createdAt: Date.now(), status: 'loading', answerLoading: false },
    ]);

    const response = await sendMessage<AgentResult>({
      type: 'agent',
      query,
      sessionId,
      history: answerHistory,
    });
    if (!response.ok) {
      updateTurn(id, { status: 'error', error: response.error });
      return;
    }

    const data = response.data;
    updateTurn(id, {
      status: 'done',
      intent: data.intent,
      effectiveQuery: data.effectiveQuery,
      items: data.items,
      searchErrors: data.searchErrors,
      searched: data.searched,
      answer: data.answer,
      answerLoading: false,
    });

    if (data.searched) {
      void sendMessage({ type: 'reflect-memory', query, intent: data.intent, sessionId }).catch(
        () => {
          // 自动反思失败不打断主流程
        },
      );
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(input);
  }

  function selectPanel(next: Panel) {
    setPanel(next);
    const url = new URL(location.href);
    if (next) url.searchParams.set('panel', next);
    else url.searchParams.delete('panel');
    history.replaceState(null, '', url.toString());
  }

  function restoreTurn(snapshot: SessionTurn): Turn {
    return {
      id: snapshot.id,
      query: snapshot.query,
      createdAt: snapshot.createdAt,
      effectiveQuery: snapshot.effectiveQuery,
      status: snapshot.status,
      error: snapshot.error,
      intent: snapshot.intent,
      items: snapshot.items,
      searchErrors: snapshot.searchErrors,
      searched: snapshot.searched,
      answer: snapshot.answer,
      answerLoading: false,
    };
  }

  function loadSessionData(session: ChatSession) {
    sessionIdRef.current = session.id;
    setCurrentSessionId(session.id);
    setTurns(session.turns.map(restoreTurn));
    setExpandedSections({});
    setInput('');
    void getSessionMaterials(session.id).then(setMaterials);
    const url = new URL(location.href);
    url.searchParams.set('session', session.id);
    url.searchParams.delete('q');
    history.replaceState(null, '', url.toString());
  }

  function newChat() {
    sessionIdRef.current = null;
    setCurrentSessionId(null);
    setTurns([]);
    setMaterials([]);
    setExpandedSections({});
    setInput('');
    setHistoryOpen(false);
    const url = new URL(location.href);
    url.searchParams.delete('q');
    url.searchParams.delete('session');
    history.replaceState(null, '', url.toString());
    inputRef.current?.focus();
  }

  async function openHistory() {
    setSessions(await getSessions());
    setHistoryOpen((open) => !open);
  }

  async function removeSession(id: string) {
    if (!window.confirm('删除这个对话？')) return;
    setSessions(await deleteSession(id));
    if (sessionIdRef.current === id) {
      newChat();
    }
  }

  useEffect(() => {
    if (!viewing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeViewer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewing]);

  function openViewer(item: ContentItem) {
    centerScrollRef.current = centerRef.current?.scrollTop ?? 0;
    setViewing(item);
  }

  function closeViewer() {
    setViewing(null);
    window.setTimeout(() => {
      if (centerRef.current) centerRef.current.scrollTop = centerScrollRef.current;
    }, 0);
  }

  function focusTurn(id: number) {
    const element = turnRefs.current.get(id);
    if (!element) return;
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    element.classList.add('flash');
    window.setTimeout(() => element.classList.remove('flash'), 1600);
  }

  function handleBubbleClick(event: MouseEvent<HTMLDivElement>, turnId: number) {
    const target = event.target as HTMLElement;
    if (target.closest('button, a, summary, input')) return;
    if (viewing) {
      closeViewer();
      window.setTimeout(() => focusTurn(turnId), 80);
      return;
    }
    focusTurn(turnId);
  }

  function handleChatDragEnter(event: DragEvent) {
    event.preventDefault();
    dragDepth.current += 1;
    setDropActive(true);
  }

  function handleChatDragOver(event: DragEvent) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleChatDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropActive(false);
  }

  async function handleChatDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDropActive(false);
    const item = readDroppedItem(event);
    if (!item) return;
    let sessionId = sessionIdRef.current;
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionIdRef.current = sessionId;
      setCurrentSessionId(sessionId);
    }
    const { material, created } = await addSessionMaterial(sessionId, item);
    setMaterials(await getSessionMaterials(sessionId));
    showToast(created ? `已收下资料「${material.item.title}」` : '这条资料已经在聊天里了');
  }

  function handleCite(turn: Turn, index: number) {
    const source = turn.answer?.sources[index - 1];
    if (!source || !turn.items) return;
    const item = turn.items.find((entry) => entry.intent === 'article' && entry.url === source.url);
    if (!item) return;

    const sectionKey = `${turn.id}:${item.intent}`;
    setExpandedSections((prev) => (prev[sectionKey] ? prev : { ...prev, [sectionKey]: true }));

    window.setTimeout(() => {
      const element = document.getElementById(`result-${turn.id}-${item.id}`);
      if (!element) return;
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.classList.add('flash');
      window.setTimeout(() => element.classList.remove('flash'), 1600);
    }, 80);
  }

  const feed: FeedEvent[] = [
    ...turns.map((turn) => ({ kind: 'turn' as const, key: `t-${turn.id}`, time: turn.createdAt, turn })),
    ...materials.map((material) => ({
      kind: 'material' as const,
      key: `m-${material.id}`,
      time: material.timestamp,
      material,
    })),
  ].sort((a, b) => a.time - b.time);

  const renderAnswer = (turn: Turn) => (
    <AIAnswerCard
      loading={turn.status === 'done' && turn.answerLoading}
      result={turn.answer ?? null}
      guessQuery={turn.effectiveQuery ?? turn.query}
      fallback={turn.searched === false ? 'unavailable' : 'guess'}
      onFollowUp={(question) => void ask(question)}
      onCite={(index) => handleCite(turn, index)}
    />
  );

  return (
    <div className={`workspace ${panel ? 'with-pane' : ''}`}>
      <div className="results-col">
        <header className="topbar">
          <span className="brand">AISearch</span>
          <div className="top-actions">
            <button type="button" className="link" onClick={newChat}>
              新对话
            </button>
            <button
              type="button"
              className={`link ${historyOpen ? 'active' : ''}`}
              onClick={() => void openHistory()}
            >
              历史
            </button>
            <button
              type="button"
              className={`link ${panel === 'settings' ? 'active' : ''}`}
              onClick={() => selectPanel(panel === 'settings' ? null : 'settings')}
            >
              设置
            </button>
          </div>
        </header>

        <div className="stage">
          <div
            className={`chat-bg ${dropActive ? 'drop-active' : ''}`}
            ref={chatRef}
            onDragEnter={handleChatDragEnter}
            onDragOver={handleChatDragOver}
            onDragLeave={handleChatDragLeave}
            onDrop={(event) => void handleChatDrop(event)}
          >
            <div className="chat-flow">
              {feed.map((event) =>
                event.kind === 'material' ? (
                  <Fragment key={event.key}>
                    <div className="chat-line right">
                      <MaterialMessage
                        material={event.material}
                        onDelete={(id) => {
                          const sessionId = sessionIdRef.current;
                          if (!sessionId) return;
                          void deleteSessionMaterial(sessionId, id).then(async () => {
                            setMaterials(await getSessionMaterials(sessionId));
                          });
                        }}
                      />
                    </div>
                    <div className="chat-line left">
                      <div className="ai-bubble receipt">
                        已收下资料「{event.material.item.title}」，后续提问会立即参考它
                      </div>
                    </div>
                  </Fragment>
                ) : (
                  <Fragment key={event.key}>
                    <div
                      className="chat-line right clickable"
                      onClick={(clickEvent) => handleBubbleClick(clickEvent, event.turn.id)}
                      title="点击定位到对应搜索结果"
                    >
                      <div className="user-bubble">{event.turn.query}</div>
                    </div>
                    <div
                      className="chat-line left clickable"
                      onClick={(clickEvent) => handleBubbleClick(clickEvent, event.turn.id)}
                      title="点击定位到对应搜索结果"
                    >
                      {event.turn.status === 'loading' ? (
                        <div className="ai-bubble thinking">正在思考…</div>
                      ) : (
                        renderAnswer(event.turn)
                      )}
                    </div>
                  </Fragment>
                ),
              )}
            </div>
          </div>

          <section className={`center-results ${viewing ? 'viewing' : ''}`} ref={centerRef}>
            {viewing ? (
              <WebViewer item={viewing} onBack={closeViewer} />
            ) : null}
            {!viewing && turns.length === 0 && (
              <div className="welcome">
                <h1>有什么想知道的？</h1>
                <p>
                  底部输入任何问题：对话在两侧流动（你的问题在右，AI
                  回答在左），搜索结果在中间。点击任意气泡可定位到对应结果；把结果卡片拖进聊天，就收进了资料记忆。
                </p>
              </div>
            )}

            {!viewing && turns.map((turn) => (
              <div
                key={turn.id}
                className="center-block"
                ref={(element) => {
                  if (element) turnRefs.current.set(turn.id, element);
                  else turnRefs.current.delete(turn.id);
                }}
              >
                <div className="center-inline-chat">
                  <div className="inline-query-row">
                    <div className="user-bubble">{turn.query}</div>
                  </div>
                  {turn.status === 'loading' ? (
                    <div className="ai-bubble thinking">正在思考…</div>
                  ) : (
                    renderAnswer(turn)
                  )}
                </div>

                {turn.status === 'loading' && (
                  <div className="ai-thinking">
                    <span className="spinner" />
                    正在检索并组织回答…
                  </div>
                )}

                {turn.status === 'error' && <div className="notice error">出错了：{turn.error}</div>}

                {turn.status === 'done' && (
                  <>
                    {turn.searched === false && (!turn.items || turn.items.length === 0) && (
                      <div className="notice">AI 直接回答，本次未进行网络搜索</div>
                    )}

                    {turn.items && turn.items.length > 0 && (
                      <ResultSections
                        items={turn.items}
                        intent={turn.intent ?? 'article'}
                        turnId={turn.id}
                        onOpen={openViewer}
                        expandedSections={expandedSections}
                        onToggleSection={(key) =>
                          setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                      />
                    )}

                    {turn.searched !== false &&
                      turn.items &&
                      turn.items.length === 0 &&
                      !turn.searchErrors?.length && (
                        <div className="notice">没有找到结果，可以换个说法再试。</div>
                      )}

                    {turn.searchErrors && turn.searchErrors.length > 0 && (
                      <div className="source-errors">
                        部分来源请求失败：
                        {turn.searchErrors
                          .map((entry) => `${entry.backend}（${entry.message}）`)
                          .join('；')}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </section>
        </div>

        {!viewing && (
          <form className="composer-bar" onSubmit={submit}>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="问点什么，或搜索任何内容…"
            />
            <button type="submit" className="primary">
              发送
            </button>
          </form>
        )}
      </div>

      {toast && <div className="chat-toast">{toast}</div>}

      {historyOpen && (
        <>
          <div className="history-backdrop" onClick={() => setHistoryOpen(false)} />
          <aside className="history-drawer">
            <div className="history-head">
              <button type="button" className="new-chat-btn" onClick={newChat}>
                ＋ 新建对话
              </button>
              <button type="button" className="pane-close" onClick={() => setHistoryOpen(false)}>
                ✕
              </button>
            </div>
            <div className="history-list">
              {sessions.length === 0 && <div className="history-empty">还没有历史对话</div>}
              {groupSessionsByDay(sessions).map((group) => (
                <div key={group.label} className="history-group">
                  <div className="history-group-label">{group.label}</div>
                  {group.sessions.map((session) => (
                    <div
                      key={session.id}
                      className={`history-item ${session.id === currentSessionId ? 'active' : ''}`}
                    >
                      <button
                        type="button"
                        className="history-open"
                        onClick={() => {
                          loadSessionData(session);
                          setHistoryOpen(false);
                        }}
                      >
                        <span className="history-title">{session.title}</span>
                        <span className="history-meta">
                          {session.turns.length} 条 · {formatHistoryTime(session.updatedAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="history-delete"
                        title="删除对话"
                        onClick={() => void removeSession(session.id)}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </aside>
        </>
      )}

      {panel === 'settings' && (
        <aside className="side-pane">
          <div className="pane-head">
            <span className="pane-title">设置</span>
            <button type="button" className="pane-close" onClick={() => selectPanel(null)}>
              ✕
            </button>
          </div>
          <iframe className="pane-iframe" src={browser.runtime.getURL('/options.html')} title="AISearch 设置" />
        </aside>
      )}
    </div>
  );
}

function MaterialMessage({
  material,
  onDelete,
}: {
  material: StoredMaterial;
  onDelete: (id: string) => void;
}) {
  const { item } = material;
  const thumbnail =
    item.intent === 'image'
      ? (item.thumbnailUrl ?? item.imageUrl)
      : item.intent === 'video'
        ? item.coverUrl
        : item.intent === 'audio'
          ? item.coverUrl
          : item.intent === 'map'
            ? item.mapImageUrl
            : item.intent === 'article'
              ? item.imageUrl
              : undefined;

  return (
    <div className="material-bubble">
      <a href={item.url} target="_blank" rel="noreferrer" className="material-link">
        {thumbnail ? (
          <img src={thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="material-type">{INTENT_LABELS[item.intent]}</span>
        )}
        <span className="material-title">{item.title}</span>
        <span className="material-meta">
          {INTENT_LABELS[item.intent]} · {item.source}
        </span>
      </a>
      <button
        type="button"
        className="material-delete"
        title="从资料记忆里删除"
        onClick={(event) => {
          event.stopPropagation();
          onDelete(material.id);
        }}
      >
        ✕
      </button>
    </div>
  );
}

function sectionGridClass(intent: Intent): string {
  if (intent === 'image') return 'image-grid';
  if (intent === 'video') return 'video-grid';
  if (intent === 'map') return 'map-grid';
  if (intent === 'data') return 'data-grid';
  return 'list';
}

function ResultSections({
  items,
  intent,
  turnId,
  onOpen,
  expandedSections,
  onToggleSection,
}: {
  items: ContentItem[];
  intent: Intent;
  turnId: number;
  onOpen: (item: ContentItem) => void;
  expandedSections: Record<string, boolean>;
  onToggleSection: (key: string) => void;
}) {
  const sections = buildSections(intent, items);
  return (
    <>
      {sections.map((section) => {
        const sectionKey = `${turnId}:${section.intent}`;
        return (
          <ResultSectionBlock
            key={section.intent}
            sectionKey={sectionKey}
            title={section.title}
            intent={section.intent}
            items={section.items}
            turnId={turnId}
            onOpen={onOpen}
            expanded={Boolean(expandedSections[sectionKey])}
            onToggle={onToggleSection}
          />
        );
      })}
    </>
  );
}

function ResultSectionBlock({
  sectionKey,
  title,
  intent,
  items,
  turnId,
  onOpen,
  expanded,
  onToggle,
}: {
  sectionKey: string;
  title: string;
  intent: Intent;
  items: ContentItem[];
  turnId: number;
  onOpen: (item: ContentItem) => void;
  expanded: boolean;
  onToggle: (key: string) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(1);

  useLayoutEffect(() => {
    const element = gridRef.current;
    if (!element) return;
    const update = () => {
      const template = getComputedStyle(element).gridTemplateColumns;
      const count = template.split(' ').filter(Boolean).length;
      if (count > 0) setColumns(count);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const first = items[0];
  const firstFullWidth = first?.intent === 'data' && first.data.kind === 'table';
  const rowSize = firstFullWidth ? 1 : Math.max(1, columns);
  const visible = expanded ? items : items.slice(0, rowSize);

  return (
    <section className="section">
      <h2>
        {title}
        <span className="count">{items.length}</span>
        {items.length > rowSize && (
          <button type="button" className="section-toggle" onClick={() => onToggle(sectionKey)}>
            {expanded ? '收起' : '展开全部'}
          </button>
        )}
      </h2>
      <div ref={gridRef} className={sectionGridClass(intent)}>
        {visible.map((item) => renderCard(item, turnId, onOpen))}
      </div>
    </section>
  );
}

function formatHistoryTime(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${minutes}`;
}

function renderCard(item: ContentItem, turnId: number, onOpen: (item: ContentItem) => void) {
  const anchorId = `result-${turnId}-${item.id}`;
  switch (item.intent) {
    case 'article':
      return <ArticleCard key={item.id} id={anchorId} item={item} onOpen={() => onOpen(item)} />;
    case 'image':
      return <ImageCard key={item.id} id={anchorId} item={item} onOpen={() => onOpen(item)} />;
    case 'video':
      return <VideoCard key={item.id} id={anchorId} item={item} onOpen={() => onOpen(item)} />;
    case 'audio':
      return <AudioCard key={item.id} id={anchorId} item={item} />;
    case 'map':
      return <MapCard key={item.id} id={anchorId} item={item} onOpen={() => onOpen(item)} />;
    case 'data':
      return <DataCard key={item.id} id={anchorId} item={item} />;
    case 'site':
    case 'download':
      return <LinkCard key={item.id} id={anchorId} item={item} onOpen={() => onOpen(item)} />;
  }
}
