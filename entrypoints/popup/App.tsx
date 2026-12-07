import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { getMemory, type SearchRecord } from '../../shared/memory';
import { getSettings } from '../../shared/storage';

export default function App() {
  const [query, setQuery] = useState('');
  const [llmReady, setLlmReady] = useState(false);
  const [memoryOn, setMemoryOn] = useState(true);
  const [recent, setRecent] = useState<SearchRecord[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    void getSettings().then((settings) => {
      setLlmReady(Boolean(settings.provider !== 'off' && settings.apiKey && settings.baseUrl && settings.model));
      setMemoryOn(settings.memoryEnabled);
    });
    void getMemory().then((records) => setRecent(records.slice(0, 5)));
  }, []);

  async function openResults(queryOverride?: string) {
    const trimmed = (queryOverride ?? query).trim();
    if (!trimmed) return;
    const url = `${browser.runtime.getURL('/results.html')}?q=${encodeURIComponent(trimmed)}`;
    await browser.tabs.create({ url });
    window.close();
  }

  function openOptions() {
    void browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
  }

  function openMemory() {
    void browser.tabs.create({ url: browser.runtime.getURL('/memory.html') });
  }

  return (
    <main className="popup">
      <header>
        <span className="brand">AISearch</span>
        <button type="button" className="link" onClick={openOptions}>
          设置
        </button>
      </header>
      <div className="search-box">
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void openResults();
          }}
          placeholder="输入你想找的内容，回车开始"
        />
        <button type="button" className="primary" onClick={() => void openResults()}>
          搜索
        </button>
      </div>

      {recent.length > 0 && (
        <div className="recent">
          <div className="recent-head">
            <span className="recent-label">最近搜索（AI 记忆）</span>
            <button type="button" className="link" onClick={openMemory}>
              查看全部
            </button>
          </div>
          <div className="recent-chips">
            {recent.map((record) => (
              <button
                key={`${record.timestamp}-${record.query}`}
                type="button"
                className="chip"
                onClick={() => void openResults(record.query)}
              >
                {record.query}
              </button>
            ))}
          </div>
        </div>
      )}

      <footer>
        {llmReady ? '意图识别：LLM 模式（支持上下文改写）' : '意图识别：规则模式（可在设置中启用 LLM）'} ·
        记忆：{memoryOn ? '开' : '关'}
      </footer>
    </main>
  );
}
