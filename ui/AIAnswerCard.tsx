import { useEffect, useState } from 'react';
import type { AnswerResult } from '../core/answer/generate';
import './ai-answer.css';

interface Props {
  loading: boolean;
  result: AnswerResult | null;
  guessQuery: string;
  /** 没有回答时的兜底样式：搜索回合显示"猜你想搜"，非搜索回合显示不可用 */
  fallback?: 'guess' | 'unavailable';
  onFollowUp: (query: string) => void;
  onCite: (index: number) => void;
}

export function AIAnswerCard({
  loading,
  result,
  guessQuery,
  fallback = 'guess',
  onFollowUp,
  onCite,
}: Props) {
  const [visible, setVisible] = useState(0);

  useEffect(() => {
    if (!result) {
      setVisible(0);
      return;
    }
    const total = result.answer.length;
    if (total === 0) return;
    setVisible(0);
    const step = Math.max(8, Math.min(40, Math.round(2600 / total)));
    const timer = window.setInterval(() => {
      setVisible((value) => {
        if (value + 2 >= total) {
          window.clearInterval(timer);
          return total;
        }
        return value + 2;
      });
    }, step);
    return () => window.clearInterval(timer);
  }, [result]);

  if (loading) {
    return (
      <section className="ai-answer loading">
        <div className="ai-answer-head">
          <span className="ai-spark">✨</span> AI 回答
          <span className="ai-typing">正在组织回答…</span>
        </div>
        <div className="skeleton-line w80" />
        <div className="skeleton-line w95" />
        <div className="skeleton-line w60" />
      </section>
    );
  }

  if (!result) {
    return (
      <section className="ai-answer guess">
        <p className="guess-text">
          <span className="ai-spark">✨</span>{' '}
          {fallback === 'unavailable'
            ? 'AI 回答暂时不可用，请稍后重试或检查设置中的 LLM 配置'
            : `我猜你想搜的是「${guessQuery}」`}
        </p>
      </section>
    );
  }

  const done = visible >= result.answer.length;
  const text = result.answer.slice(0, visible);
  const parts = text.split(/(\[\d+\])/g);

  return (
    <section className="ai-answer">
      <div className="ai-answer-head">
        <span className="ai-spark">✨</span> AI 回答
        <span className="ai-sources-badge">
          {result.sources.length > 0
            ? `基于 ${result.sources.length} 个来源${result.materialsUsed > 0 ? ` + ${result.materialsUsed} 条附件` : ''}`
            : result.materialsUsed > 0
              ? `结合了 ${result.materialsUsed} 条附件`
              : 'AI 直接回答'}
        </span>
        {!done && <span className="ai-typing">生成中…</span>}
      </div>

      <p className="ai-answer-text">
        {parts.map((part, index) => {
          const match = /^\[(\d+)\]$/.exec(part);
          if (match) {
            const num = Number(match[1]);
            const valid = num >= 1 && num <= result.sources.length;
            return (
              <button
                key={index}
                type="button"
                className="ai-cite"
                disabled={!valid}
                onClick={() => valid && onCite(num)}
                title={valid ? `查看来源 ${num}` : undefined}
              >
                [{num}]
              </button>
            );
          }
          return <span key={index}>{part}</span>;
        })}
        {!done && <span className="ai-cursor">▍</span>}
      </p>

      {done && result.materialTitles.length > 0 && (
        <div className="ai-materials">参考附件：{result.materialTitles.join('、')}</div>
      )}

      {done && result.followUps.length > 0 && (
        <div className="ai-followups">
          <span className="ai-follow-label">继续追问</span>
          {result.followUps.map((question) => (
            <button
              key={question}
              type="button"
              className="ai-follow-chip"
              onClick={() => onFollowUp(question)}
            >
              {question}
            </button>
          ))}
        </div>
      )}

      <details className="ai-sources">
        <summary>参考来源（{result.sources.length}）</summary>
        <ol>
          {result.sources.map((item) => (
            <li key={item.index}>
              <a href={item.url} target="_blank" rel="noreferrer">
                {item.title}
              </a>
              <span className="ai-source-tag">{item.source}</span>
            </li>
          ))}
        </ol>
      </details>

      <div className="ai-disclaimer">回答由 AI 基于检索结果生成，重要信息请核对来源</div>
    </section>
  );
}
