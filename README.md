# AISearch

**意图驱动的搜索结果统一渲染层** — Chrome 浏览器扩展

用户输入搜索词后，扩展用 LLM（或规则）自动识别搜索意图（文章 / 图片 / 视频 / 特定网站 / 下载资源），按意图从多个来源抓取内容，并在扩展页面内统一渲染、直接消费：

- AI 回答：问答型查询（如"黑洞是什么"）在结果顶部直接给出带引用 [1][2] 的 AI 回答，可点击引用定位来源、可用追问芯片继续检索
- 文章：标题 + 摘要卡片（阅读模式/PDF 视图在后续阶段）
- 图片：画廊式网格
- 视频：页内直接播放（B站官方播放器嵌入）
- 特定网站 / 下载资源：直达卡片（真实来源适配器在后续阶段接入）
- AI 记忆：搜索默认自动记入记忆；按 CoALA 分层做"记忆 = prompt 管理"——工作记忆（每次组装的 prompt）、情景记忆（搜索记录，LLM 按编号检索选用）、语义记忆（LLM 反思生成的用户关注摘要）。结果页为分栏工作台：左栏结果，右侧 62% 侧面板以**聊天流**展示记忆（可编辑/删除/继续搜索），设置也在此面板打开，不再跳新标签。页面上还有可拖动的「记忆小怪兽」🧠：把任意图片拖给它，它会「张嘴→咀嚼→满足」地把图片收进记忆

目标：减少跨站跳转与广告干扰，把"答案 + 内容消费"收进一个页面。

## 调研定位

对标与差异（详见 [docs/开题报告内容.md](docs/开题报告内容.md)）：

| 产品 | 它解决什么 | 本项目的差异 |
|---|---|---|
| Perplexity | AI 答案 + 引用 | 本项目直接页内消费内容，而非跳转原文 |
| Vane | 多检索模式 + 答案 | 本项目自动识别意图，无需手动选模式 |
| Morphic | 生成式 UI 渲染 | 借鉴其"意图 → JSON → 组件渲染"范式 |
| SearXNG | 多引擎聚合检索 | 可作为检索后端，本项目补上意图路由与统一消费层 |

## 开发

技术栈：WXT (MV3) + React + TypeScript + zod + linkedom；测试 Vitest。

```bash
npm install
npm run dev      # 开发模式
npm run check    # 提交前必跑：typecheck + 单测 + 构建
npm run build    # 产物在 .output/chrome-mv3/，用 Chrome "加载已解压的扩展程序"
```

无 LLM Key 也能用：意图识别回退到规则模式；数据来自 Bing（文章/图片）与哔哩哔哩搜索 API（视频）。设置页可启用 OpenAI 兼容的 LLM（DeepSeek / 智谱 / 百炼 / OpenAI 预设）。输入 `demo` 可离线查看全部卡片样式的演示数据。

## 仓库结构

```
AISearch/
├── entrypoints/          # Chrome 入口：background / popup / results / options
├── core/
│   ├── types.ts          # 契约：Intent / ContentItem / SearchResult
│   ├── intent/           # 意图识别：LLM + 记忆 prompt 组装 + zod 校验 + 规则兜底
│   ├── memory/           # 记忆反思：用户关注摘要生成
│   ├── llm/              # OpenAI 兼容 chat 公共封装
│   ├── search/           # 检索适配器与注册表（bing / bing-images / bilibili / demo）
│   └── render/           # 意图 → 分组视图
├── ui/                   # 卡片组件（文章/图片/视频/链接）
├── shared/               # storage、消息协议、HTML 工具
├── tests/                # Vitest 单测
└── docs/                 # 开题报告、开发日志（开发对接文件）
```

## 进度

- [x] Phase 1：基本可用的插件（意图识别 + 三个真实来源 + 统一渲染 + 设置页）
- [x] Phase 2：AI 记忆与上下文搜索（记忆存储 + LLM 上下文改写 + popup 最近搜索）
- [x] Phase 2.1：记忆管理体系（管理页可编辑/删除 + 上下文窗口设置 + 侧栏设置页）
- [x] Phase 2.2 / 2.3：记忆写入修复 + 分层 prompt 管理；分栏工作台与聊天式记忆面板
- [x] Phase 2.4：记忆小怪兽——拖拽图片「喂」进记忆并触发三态动画
- [x] Phase 3：AI 回答——问答型查询 RAG 直接作答（引用定位 + 追问闭环）
- [ ] Phase 3：候选见 [docs/开发日志.md](docs/开发日志.md)（阅读模式、site/download 来源、更多检索后端）

## 技术约束

- 默认仅支持 Chrome（Manifest V3）
- 视频只接官方嵌入，避免盗链与版权风险
- 外部内容一律纯文本渲染，不注入外部 HTML；LLM API Key 仅存本机 storage
