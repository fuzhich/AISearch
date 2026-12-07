import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { getSettings } from '../../shared/storage';

export default function App() {
  const [query, setQuery] = useState('');
  const [llmReady, setLlmReady] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    void getSettings().then((settings) => {
      setLlmReady(Boolean(settings.provider !== 'off' && settings.apiKey && settings.baseUrl && settings.model));
    });
  }, []);

  async function openResults() {
    const trimmed = query.trim();
    if (!trimmed) return;
    const url = `${browser.runtime.getURL('/results.html')}?q=${encodeURIComponent(trimmed)}`;
    await browser.tabs.create({ url });
    window.close();
  }

  function openOptions() {
    void browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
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
      <footer>{llmReady ? '意图识别：LLM 模式' : '意图识别：规则模式（可在设置中启用 LLM）'}</footer>
    </main>
  );
}
