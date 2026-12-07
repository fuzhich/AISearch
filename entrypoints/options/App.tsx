import { useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  getSettings,
  saveSettings,
  type Settings,
} from '../../shared/storage';

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void getSettings().then((stored) => {
      setSettings(stored);
      setLoaded(true);
    });
  }, []);

  function applyPreset(providerId: string) {
    const preset = PROVIDER_PRESETS.find((item) => item.id === providerId);
    if (!preset) return;
    setSettings((prev) => ({ ...prev, provider: providerId, baseUrl: preset.baseUrl, model: preset.model }));
  }

  async function save() {
    await saveSettings(settings);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  }

  if (!loaded) return null;

  return (
    <main className="options">
      <h1>AISearch 设置</h1>

      <section>
        <h2>意图识别 LLM（可选）</h2>
        <p className="hint">
          不启用时使用规则识别。API Key 仅保存在本机浏览器 storage 中；扩展权限只声明了下列预设服务商的域名。
        </p>

        <label>
          服务商
          <select value={settings.provider} onChange={(event) => applyPreset(event.target.value)}>
            {PROVIDER_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          API Base URL
          <input
            value={settings.baseUrl}
            onChange={(event) => setSettings({ ...settings, baseUrl: event.target.value })}
            placeholder="https://api.deepseek.com/v1"
          />
        </label>

        <label>
          模型
          <input
            value={settings.model}
            onChange={(event) => setSettings({ ...settings, model: event.target.value })}
            placeholder="deepseek-chat"
          />
        </label>

        <label>
          API Key
          <input
            type="password"
            value={settings.apiKey}
            onChange={(event) => setSettings({ ...settings, apiKey: event.target.value })}
            placeholder="sk-…"
            autoComplete="off"
          />
        </label>

        <div className="actions">
          <button type="button" className="primary" onClick={() => void save()}>
            保存
          </button>
          {saved && <span className="saved">已保存</span>}
        </div>
      </section>

      <section>
        <h2>关于</h2>
        <p className="hint">AISearch v0.1.0 · Phase 1 原型。数据来源：Bing 网页 / Bing 图片 / 哔哩哔哩。</p>
        <p className="hint">不配置 LLM 时，尝试查询「猫咪视频」或「猫的图片」，输入 demo 可查看全部卡片样式的演示。</p>
      </section>
    </main>
  );
}
