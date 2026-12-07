import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { INTENTS, INTENT_LABELS, type Intent } from '../../core/types';
import { selectContextRecords } from '../../core/intent/context';
import {
  clearMemory,
  clearMemoryProfile,
  deleteMemory,
  getMemory,
  getMemoryProfile,
  saveMemoryProfile,
  updateMemory,
  type SearchRecord,
} from '../../shared/memory';
import { getSettings } from '../../shared/storage';
import { sendMessage } from '../../shared/messaging';

interface Draft {
  query: string;
  effectiveQuery: string;
  intent: Intent;
}

export default function App() {
  const [records, setRecords] = useState<SearchRecord[]>([]);
  const [windowSize, setWindowSize] = useState(5);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>({ query: '', effectiveQuery: '', intent: 'article' });
  const [profileDraft, setProfileDraft] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [generating, setGenerating] = useState(false);

  async function reload() {
    const [memory, settings, profile] = await Promise.all([
      getMemory(),
      getSettings(),
      getMemoryProfile(),
    ]);
    setRecords(memory);
    setWindowSize(settings.contextWindow);
    setProfileDraft(profile);
    setLoaded(true);
  }

  useEffect(() => {
    void reload();
  }, []);

  const contextTimestamps = new Set(
    selectContextRecords(records, windowSize).map((record) => record.timestamp),
  );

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

  async function clearAll() {
    if (!window.confirm('清空全部搜索记忆？')) return;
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
    setProfileDraft(response.data.profile);
    setProfileMsg('摘要已生成并保存，将注入下次搜索的 prompt');
  }

  async function saveProfile() {
    await saveMemoryProfile(profileDraft.trim());
    setProfileMsg('摘要已保存');
  }

  async function clearProfile() {
    await clearMemoryProfile();
    setProfileDraft('');
    setProfileMsg('摘要已清除');
  }

  function openSettings() {
    void browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
  }

  function openSearch() {
    void browser.tabs.create({ url: browser.runtime.getURL('/results.html') });
  }

  return (
    <div className="page">
      <header className="topbar">
        <span className="brand">AISearch · AI 记忆</span>
        <div className="head-actions">
          <button type="button" className="link" onClick={openSearch}>
            去搜索
          </button>
          <button type="button" className="link" onClick={openSettings}>
            设置
          </button>
          <button type="button" className="link danger" onClick={() => void clearAll()}>
            清空全部
          </button>
        </div>
      </header>

      <main>
        <p className="intro">
          每次搜索都会自动记入记忆。前 <strong>{windowSize}</strong>{' '}
          条（去重后）会作为下次 LLM 识别的候选上下文，可直接编辑「生效查询」来修正上下文。当前共{' '}
          <strong>{records.length}</strong> 条，最多保存 30 条。
        </p>

        <div className="profile-card">
          <div className="profile-head">
            <span className="profile-title">用户关注摘要（长期记忆，会注入每次 prompt）</span>
            <div className="profile-actions">
              <button
                type="button"
                className="link"
                disabled={generating}
                onClick={() => void generateProfile()}
              >
                {generating ? '生成中…' : 'LLM 生成'}
              </button>
              <button type="button" className="link" onClick={() => void saveProfile()}>
                保存
              </button>
              <button type="button" className="link danger" onClick={() => void clearProfile()}>
                清除
              </button>
            </div>
          </div>
          <textarea
            value={profileDraft}
            onChange={(event) => setProfileDraft(event.target.value)}
            placeholder="暂无摘要。点击「LLM 生成」从搜索记忆中总结你的关注点（需先在设置中启用 LLM），也可以手动编辑。"
            rows={4}
          />
          {profileMsg && <div className="profile-msg">{profileMsg}</div>}
        </div>

        {loaded && records.length === 0 && (
          <div className="notice">还没有记忆。去搜索一下吧，每次搜索都会自动记入。</div>
        )}

        <ul className="memory-list">
          {records.map((record) => (
            <li key={record.timestamp} className="memory-item">
              {editing === record.timestamp ? (
                <div className="editor">
                  <label>
                    原始查询
                    <input
                      value={draft.query}
                      onChange={(event) => setDraft({ ...draft, query: event.target.value })}
                    />
                  </label>
                  <label>
                    生效查询（作为上下文）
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
                      onClick={() => void saveEdit(record.timestamp)}
                    >
                      保存
                    </button>
                    <button type="button" className="secondary small" onClick={() => setEditing(null)}>
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="item-head">
                    <span className="time">{formatTime(record.timestamp)}</span>
                    <span className="intent-tag">{INTENT_LABELS[record.intent]}</span>
                    {contextTimestamps.has(record.timestamp) && <span className="ctx-tag">上下文中</span>}
                  </div>
                  <div className="item-body">
                    <div className="query-line">
                      <span className="label">查询</span>
                      <span>{record.query}</span>
                    </div>
                    {record.effectiveQuery !== record.query && (
                      <div className="query-line">
                        <span className="label">生效</span>
                        <span>{record.effectiveQuery}</span>
                      </div>
                    )}
                  </div>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => startEdit(record)}>
                      编辑
                    </button>
                    <button
                      type="button"
                      className="link danger"
                      onClick={() => void remove(record.timestamp)}
                    >
                      删除
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', { hour12: false });
}
