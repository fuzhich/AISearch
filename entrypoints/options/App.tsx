import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  getSettings,
  saveSettings,
  type Settings,
} from '../../shared/storage';
import { clearMemory } from '../../shared/memory';

const CUSTOM_MODEL = '__custom__';

const TABS = [
  { id: 'llm', label: '意图识别 LLM' },
  { id: 'memory', label: '记忆与上下文' },
  { id: 'sources', label: '数据源' },
  { id: 'about', label: '关于' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function App() {
  const [tab, setTab] = useState<TabId>('llm');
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

  async function toggleArticleImages(enabled: boolean) {
    if (!enabled) {
      await browser.permissions.remove({ origins: ['<all_urls>'] });
      setSettings((prev) => ({ ...prev, articleImagesEnabled: false }));
      return;
    }
    const granted = await browser.permissions.request({ origins: ['<all_urls>'] });
    setSettings((prev) => ({ ...prev, articleImagesEnabled: granted }));
  }

  function openResultsPage() {
    void browser.tabs.create({ url: browser.runtime.getURL('/results.html') });
  }

  if (!loaded) return null;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="side-brand">AISearch 设置</div>
        <nav>
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`side-item ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="side-foot">v0.1.0 · Phase 16</div>
      </aside>

      <main className="content">
        {tab === 'llm' && (
          <section>
            <h2>意图识别 LLM（可选）</h2>
            <p className="hint">
              选择服务商后，Base URL 与模型自动带出，只需填入对应厂商的 API Key。Key
              仅保存在本机浏览器 storage 中，不会上传到其他地方。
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

            <div className="actions">
              <button type="button" className="primary" onClick={() => void save()}>
                保存
              </button>
              {saved && <span className="saved">已保存</span>}
            </div>
          </section>
        )}

        {tab === 'memory' && (
          <section>
            <h2>记忆与上下文</h2>
            <p className="hint">
              每次搜索都会自动保存为记忆（默认开启）。启用 LLM 后，记忆会按「相关度 + 新近度 +
              使用次数」由 LLM 检索选用（不再只取最近几条），并自动改写查询；「用户关注画像」会由 AI
              在后台自动小步更新并注入每次 prompt。
            </p>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={settings.memoryEnabled}
                onChange={(event) => setSettings({ ...settings, memoryEnabled: event.target.checked })}
              />
              启用搜索记忆与上下文
            </label>

            <label>
              记忆注入预算（LLM 每轮最多选用几条记忆）
              <select
                value={String(settings.contextWindow)}
                onChange={(event) =>
                  setSettings({ ...settings, contextWindow: Number(event.target.value) || 5 })
                }
              >
                <option value="1">1 条</option>
                <option value="3">3 条</option>
                <option value="5">5 条</option>
                <option value="10">10 条</option>
              </select>
            </label>

            <label>
              资料关联程度（{settings.materialAffinity}）
              <input
                type="range"
                min="0"
                max="100"
                step="10"
                value={settings.materialAffinity}
                onChange={(event) =>
                  setSettings({ ...settings, materialAffinity: Number(event.target.value) })
                }
              />
            </label>
            <p className="hint">
              0 = 完全不引用拖入的资料；数值越高，回答越容易用上资料（最多 3 条）。默认 50 =
              仅在相关问题/明确指代时引用。
            </p>

            <div className="actions wrap">
              <button type="button" className="primary" onClick={() => void save()}>
                保存
              </button>
              <button type="button" className="secondary" onClick={openResultsPage}>
                打开搜索页
              </button>
              <button
                type="button"
                className="secondary danger"
                onClick={() => {
                  void clearMemory().then(() => setMemoryCleared(true));
                }}
              >
                清空记忆
              </button>
              {saved && <span className="saved">已保存</span>}
              {memoryCleared && <span className="saved">已清空</span>}
            </div>
          </section>
        )}

        {tab === 'sources' && (
          <section>
            <h2>数据源</h2>
            <p className="hint">
              B站视频搜索已改用 WBI 签名接口，无需配置。Pexels 作为视频兜底源：在 pexels.com/api
              免费注册即可获取 Key，填入后 B 站失败时仍能出视频结果（库存素材视频、英文内容库）。
            </p>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={settings.multiSearchEnabled}
                onChange={(event) =>
                  setSettings({ ...settings, multiSearchEnabled: event.target.checked })
                }
              />
              允许多轮检索（AI 自行决定是否分多次检索）
            </label>

            <label>
              最多检索次数
              <select
                value={String(settings.searchMaxRounds)}
                onChange={(event) =>
                  setSettings({ ...settings, searchMaxRounds: Number(event.target.value) || 1 })
                }
              >
                <option value="1">1 次（单次检索）</option>
                <option value="2">2 次</option>
                <option value="3">3 次</option>
              </select>
            </label>

            <label>
              每轮最多保留条数
              <select
                value={String(settings.searchMaxPerRound)}
                onChange={(event) =>
                  setSettings({ ...settings, searchMaxPerRound: Number(event.target.value) || 10 })
                }
              >
                <option value="5">5 条</option>
                <option value="10">10 条</option>
                <option value="15">15 条</option>
              </select>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={settings.deepseekSearchEnabled}
                onChange={(event) =>
                  setSettings({ ...settings, deepseekSearchEnabled: event.target.checked })
                }
              />
              使用 DeepSeek 联网搜索（仅 DeepSeek 服务商生效）
            </label>
            <p className="hint">
              启用后文章意图会同时调用 DeepSeek 官方搜索接口（约 0.005 元/次，按查询计费），
              与 Bing 结果去重合并，摘要与正文质量更高。
            </p>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={settings.articleImagesEnabled}
                onChange={(event) => void toggleArticleImages(event.target.checked)}
              />
              为文章卡片抓取网页配图（需授权访问网站）
            </label>
            <p className="hint">
              开启后最多为前 6 篇文章读取网页头部的配图地址（og:image / twitter:image），
              仅抓取图片 URL，不保存或上传网页内容；关闭时会撤销该授权。
            </p>

            <label>
              Pexels API Key（可选）
              <input
                value={settings.pexelsApiKey}
                onChange={(event) => setSettings({ ...settings, pexelsApiKey: event.target.value })}
                placeholder="粘贴 Pexels API Key"
                autoComplete="off"
              />
            </label>

            <label>
              高德地图 Web 服务 Key（可选）
              <input
                value={settings.amapKey}
                onChange={(event) => setSettings({ ...settings, amapKey: event.target.value })}
                placeholder="在 lbs.amap.com 免费申请后粘贴"
                autoComplete="off"
              />
            </label>
            <p className="hint">
              配置后「地图」类查询会渲染地点卡片与静态地图（静态图片，不加载远程
              JS）；不配置时地图意图回退为普通网页结果。
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={() => void save()}>
                保存
              </button>
              {saved && <span className="saved">已保存</span>}
            </div>
          </section>
        )}

        {tab === 'about' && (
          <section>
            <h2>关于</h2>
            <p className="hint">
              AISearch v0.1.0 · Phase 16。数据来源：Bing 网页 / Bing 图片 / 哔哩哔哩 /
              Audius 音乐 / 高德地图（可选）/ Frankfurter 汇率 / Open-Meteo 天气 /
              世界银行开放数据 / DeepSeek 搜索（可选）/ Pexels（可选）。
            </p>
            <p className="hint">
              AI 采用工具调用循环：模型自主调用 search / use_materials / recall_memory /
              render_data / propose_followups，系统执行并回填结果，最终一次返回回答与卡片；
              查到的数字可整理成表格卡或图表卡。
            </p>
            <p className="hint">
              不配置 LLM 时，尝试查询「猫咪视频」或「猫的图片」，输入 demo 可查看全部卡片样式的演示。
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
