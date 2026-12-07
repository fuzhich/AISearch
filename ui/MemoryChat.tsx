import { useEffect, useState, type FormEvent } from 'react';
import { INTENTS, INTENT_LABELS, type Intent } from '../core/types';
import { selectContextRecords } from '../core/intent/context';
import {
  clearMemory,
  clearMemoryProfile,
  deleteImageMemory,
  deleteMemory,
  getImageMemories,
  getMemory,
  getMemoryProfile,
  saveMemoryProfile,
  updateMemory,
  type ImageMemory,
  type SearchRecord,
} from '../shared/memory';
import { getSettings } from '../shared/storage';
import { sendMessage } from '../shared/messaging';
import './memory-chat.css';

interface Props {
  refreshToken: number;
  searching: boolean;
  onSearch: (query: string) => void;
}

interface Draft {
  query: string;
  effectiveQuery: string;
  intent: Intent;
}

type Turn =
  | { kind: 'search'; timestamp: number; record: SearchRecord }
  | { kind: 'image'; timestamp: number; memory: ImageMemory };

export function MemoryChat({ refreshToken, searching, onSearch }: Props) {
  const [records, setRecords] = useState<SearchRecord[]>([]);
  const [images, setImages] = useState<ImageMemory[]>([]);
  const [windowSize, setWindowSize] = useState(5);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>({ query: '', effectiveQuery: '', intent: 'article' });
  const [profile, setProfile] = useState('');
  const [profileDraft, setProfileDraft] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [generating, setGenerating] = useState(false);
  const [input, setInput] = useState('');

  async function reload() {
    const [memory, settings, storedProfile, savedImages] = await Promise.all([
      getMemory(),
      getSettings(),
      getMemoryProfile(),
      getImageMemories(),
    ]);
    setRecords(memory);
    setImages(savedImages);
    setWindowSize(settings.contextWindow);
    setProfile(storedProfile);
    setProfileDraft(storedProfile);
    setLoaded(true);
  }

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken]);

  const contextTimestamps = new Set(
    selectContextRecords(records, windowSize).map((record) => record.timestamp),
  );

  const timeline: Turn[] = [
    ...records.map((record) => ({ kind: 'search' as const, timestamp: record.timestamp, record })),
    ...images.map((memory) => ({ kind: 'image' as const, timestamp: memory.timestamp, memory })),
  ].sort((a, b) => a.timestamp - b.timestamp);

  function startEdit(record: SearchRecord) {
    setEditing(record.timestamp);
    setDraft({ query: record.query, effectiveQuery: record.effectiveQuery, intent: record.intent });
  }

  async function saveEdit(timestamp: number) {
    const effectiveQuery = draft.effectiveQuery.trim() || draft.query.trim();
    const query = draft.query.trim() || effectiveQuery;
    if (!query) return;
    await updateMemory(timestamp, { query, effectiveQuery, intent: draft.intent });
    setEditing(null);
    await reload();
  }

  async function remove(timestamp: number) {
    if (!window.confirm('删除这条记忆？')) return;
    await deleteMemory(timestamp);
    await reload();
  }

  async function removeImage(id: string) {
    if (!window.confirm('删除这条图片记忆？')) return;
    await deleteImageMemory(id);
    await reload();
  }

  async function clearAll() {
    if (!window.confirm('清空全部记忆（搜索记录与图片）？')) return;
    await clearMemory();
    await reload();
  }

  async function generateProfile() {
    setGenerating(true);
    setProfileMsg('');
    const response = await sendMessage<{ profile: string }>({ type: 'summarize-memory' });
    setGenerating(false);
    if (!response.ok) {
      setProfileMsg(response.error);
      return;
    }
    setProfile(response.data.profile);
    setProfileDraft(response.data.profile);
    setProfileMsg('摘要已生成并保存');
  }

  async function saveProfileEdit() {
    const next = profileDraft.trim();
    await saveMemoryProfile(next);
    setProfile(next);
    setEditingProfile(false);
    setProfileMsg('摘要已保存');
  }

  async function clearProfile() {
    await clearMemoryProfile();
    setProfile('');
    setProfileDraft('');
    setEditingProfile(false);
    setProfileMsg('摘要已清除');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || searching) return;
    setInput('');
    onSearch(trimmed);
  }

  return (
    <div className="chat">
      <div className="chat-scroll">
        <div className="system-card">
          <div className="system-head">
            <span className="system-title">长期记忆 · AI 对你的印象</span>
            <div className="system-actions">
              <button
                type="button"
                className="link"
                disabled={generating}
                onClick={() => void generateProfile()}
              >
                {generating ? '生成中…' : 'LLM 生成'}
              </button>
              {!editingProfile && (
                <button type="button" className="link" onClick={() => setEditingProfile(true)}>
                  编辑
                </button>
              )}
              <button type="button" className="link danger" onClick={() => void clearProfile()}>
                清除
              </button>
            </div>
          </div>

          {editingProfile ? (
            <div className="system-editor">
              <textarea
                value={profileDraft}
                onChange={(event) => setProfileDraft(event.target.value)}
                rows={3}
                placeholder="总结用户的关注点与搜索偏好…"
              />
              <div className="row-actions">
                <button type="button" className="primary small" onClick={() => void saveProfileEdit()}>
                  保存
                </button>
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => {
                    setEditingProfile(false);
                    setProfileDraft(profile);
                  }}
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <p className="system-text">
              {profile || '（暂无。点击「LLM 生成」从搜索记忆总结你的关注点，需先在设置中启用 LLM。）'}
            </p>
          )}
          {profileMsg && <div className="profile-msg">{profileMsg}</div>}
        </div>

        <div className="stream-tools">
          <span>
            最近 {windowSize} 条有效搜索记忆会作为 LLM 候选上下文；把图片拖到左侧「记忆」图标也可收进来
          </span>
          {timeline.length > 0 && (
            <button type="button" className="link danger" onClick={() => void clearAll()}>
              清空全部记忆
            </button>
          )}
        </div>

        {loaded && timeline.length === 0 && (
          <div className="chat-empty">还没有记忆。每次搜索都会自动记在这里，按对话方式查看。</div>
        )}

        {timeline.map((turn) =>
          turn.kind === 'image' ? (
            <div key={`image-${turn.memory.id}`} className="turn">
              <div className="msg user">
                <div className="bubble image-bubble">
                  <img
                    src={turn.memory.thumbnailUrl ?? turn.memory.imageUrl}
                    alt={turn.memory.title}
                    referrerPolicy="no-referrer"
                  />
                  <span className="image-caption">{turn.memory.title}</span>
                </div>
                <div className="msg-meta">{formatTime(turn.timestamp)}</div>
              </div>
              <div className="msg assistant">
                <div className="bubble">已收进记忆（{turn.memory.source}）</div>
                <div className="msg-meta">
                  <span className="intent-tag">图片</span>
                  <button
                    type="button"
                    className="link danger"
                    onClick={() => void removeImage(turn.memory.id)}
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ) : editing === turn.record.timestamp ? (
            <div key={turn.record.timestamp} className="edit-card">
              <label>
                原始查询
                <input
                  value={draft.query}
                  onChange={(event) => setDraft({ ...draft, query: event.target.value })}
                />
              </label>
              <label>
                生效查询（上下文使用）
                <input
                  value={draft.effectiveQuery}
                  onChange={(event) => setDraft({ ...draft, effectiveQuery: event.target.value })}
                />
              </label>
              <label>
                意图
                <select
                  value={draft.intent}
                  onChange={(event) => setDraft({ ...draft, intent: event.target.value as Intent })}
                >
                  {INTENTS.map((intent) => (
                    <option key={intent} value={intent}>
                      {INTENT_LABELS[intent]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="row-actions">
                <button
                  type="button"
                  className="primary small"
                  onClick={() => void saveEdit(turn.record.timestamp)}
                >
                  保存
                </button>
                <button type="button" className="secondary small" onClick={() => setEditing(null)}>
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div key={turn.record.timestamp} className="turn">
              <div className="msg user">
                <div className="bubble">{turn.record.query}</div>
                <div className="msg-meta">{formatTime(turn.record.timestamp)}</div>
              </div>
              <div className="msg assistant">
                <div className="bubble">
                  {turn.record.effectiveQuery !== turn.record.query ? (
                    <>
                      <span className="rewrite-note">已结合上下文改写</span>
                      按「{turn.record.effectiveQuery}」检索
                    </>
                  ) : (
                    <>按「{INTENT_LABELS[turn.record.intent]}」意图检索</>
                  )}
                </div>
                <div className="msg-meta">
                  <span className="intent-tag">{INTENT_LABELS[turn.record.intent]}</span>
                  {contextTimestamps.has(turn.record.timestamp) && (
                    <span className="ctx-tag">上下文中</span>
                  )}
                  <button type="button" className="link" onClick={() => startEdit(turn.record)}>
                    编辑
                  </button>
                  <button
                    type="button"
                    className="link danger"
                    onClick={() => void remove(turn.record.timestamp)}
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ),
        )}
      </div>

      <form className="chat-composer" onSubmit={submit}>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="继续搜索（会自动带上记忆）…"
          disabled={searching}
        />
        <button type="submit" className="primary" disabled={searching}>
          {searching ? '搜索中…' : '搜索'}
        </button>
      </form>
    </div>
  );
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${minutes}`;
}
