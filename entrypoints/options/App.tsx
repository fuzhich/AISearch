import { useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  getSettings,
  saveSettings,
  type Settings,
} from '../../shared/storage';
import { clearMemory } from '../../shared/memory';

const CUSTOM_MODEL = '__custom__';

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [customModel, setCustomModel] = useState(false);
  const [memoryCleared, setMemoryCleared] = useState(false);

  useEffect(() => {
    void getSettings().then((stored) => {
      setSettings(stored);
      const current = PROVIDER_PRESETS.find((preset) => preset.id === stored.provider);
      setCustomModel(Boolean(current && stored.model !== '' && !current.models.includes(stored.model)));
      setLoaded(true);
    });
  }, []);

  const preset = PROVIDER_PRESETS.find((item) => item.id === settings.provider);
  const usesLlm = settings.provider !== 'off' && Boolean(preset);
  const modelIsCustom = usesLlm && (customModel || !preset?.models.includes(settings.model));
  const modelSelectValue = !usesLlm ? '' : modelIsCustom ? CUSTOM_MODEL : settings.model;

  function applyProvider(providerId: string) {
    const next = PROVIDER_PRESETS.find((item) => item.id === providerId);
    if (!next) return;
    setCustomModel(false);
    setSettings((prev) => ({
      ...prev,
      provider: providerId,
      baseUrl: next.baseUrl,
      model: next.models[0] ?? '',
    }));
  }

  function applyModel(value: string) {
    if (value === CUSTOM_MODEL) {
      setCustomModel(true);
      setSettings((prev) => ({ ...prev, model: '' }));
      return;
    }
    setCustomModel(false);
    setSettings((prev) => ({ ...prev, model: value }));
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
          选择服务商后，Base URL 与模型自动带出，只需填入对应厂商的 API Key。Key 仅保存在本机浏览器
          storage 中，不会上传到其他地方。
        </p>

        <label>
          服务商
          <select value={settings.provider} onChange={(event) => applyProvider(event.target.value)}>
            {PROVIDER_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        {usesLlm && (
          <>
            <label>
              Base URL（随服务商自动填充）
              <input className="readonly" value={settings.baseUrl} readOnly />
            </label>

            <label>
              模型
              <select value={modelSelectValue} onChange={(event) => applyModel(event.target.value)}>
                {(preset?.models ?? []).map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
                <option value={CUSTOM_MODEL}>自定义模型…</option>
              </select>
            </label>

            {modelIsCustom && (
              <label>
                自定义模型名称
                <input
                  value={settings.model}
                  onChange={(event) => setSettings({ ...settings, model: event.target.value })}
                  placeholder="输入模型 ID"
                />
              </label>
            )}

            <label>
              API Key
              <input
                type="password"
                value={settings.apiKey}
                onChange={(event) => setSettings({ ...settings, apiKey: event.target.value })}
                placeholder="粘贴对应厂商的 API Key"
                autoComplete="off"
              />
            </label>

            <p className="hint">切换服务商后请确认 API Key 是该厂商的（不同厂商 Key 不通用）。</p>
          </>
        )}

        {!usesLlm && <p className="hint">当前为规则识别模式，无需 API Key。</p>}
      </section>

      <section>
        <h2>上下文记忆（AI 记忆）</h2>
        <p className="hint">
          开启后，最近 10 次搜索会保存在本机，并作为后续查询的上下文。例如先搜「黑洞」，再搜「它的视频」，LLM
          会把查询改写为「黑洞 视频」再检索。规则模式下只保存记忆，不做改写。
        </p>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.memoryEnabled}
            onChange={(event) => setSettings({ ...settings, memoryEnabled: event.target.checked })}
          />
          启用上下文记忆
        </label>
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              void clearMemory().then(() => setMemoryCleared(true));
            }}
          >
            清空记忆
          </button>
          {memoryCleared && <span className="saved">已清空</span>}
        </div>
      </section>

      <div className="actions page-actions">
        <button type="button" className="primary" onClick={() => void save()}>
          保存
        </button>
        {saved && <span className="saved">已保存</span>}
        <span className="hint page-hint">记忆开关与 LLM 配置一起保存</span>
      </div>

      <section>
        <h2>关于</h2>
        <p className="hint">AISearch v0.1.0 · Phase 1 原型。数据来源：Bing 网页 / Bing 图片 / 哔哩哔哩。</p>
        <p className="hint">
          不配置 LLM 时，尝试查询「猫咪视频」或「猫的图片」，输入 demo 可查看全部卡片样式的演示。
        </p>
      </section>
    </main>
  );
}
