import type { DataItem } from '../../types';
import type { SearchBackend } from '../types';
import { formatCompact } from '../format';

interface FrankfurterResponse {
  base?: string;
  rates?: Record<string, Record<string, number>>;
}

const CURRENCIES = [
  { code: 'USD', label: '美元', regex: /美元|美金|usd|dollar/i },
  { code: 'CNY', label: '人民币', regex: /人民币|rmb|cny/i },
  { code: 'EUR', label: '欧元', regex: /欧元|eur/i },
  { code: 'JPY', label: '日元', regex: /日元|日圆|jpy/i },
  { code: 'GBP', label: '英镑', regex: /英镑|gbp/i },
  { code: 'HKD', label: '港币', regex: /港币|港元|hkd/i },
];

export const frankfurterBackend: SearchBackend = {
  id: 'frankfurter',
  label: 'Frankfurter 汇率',
  supportedIntents: ['data'],
  test: (query) => /汇率|美元|美金|人民币|欧元|日元|英镑|港币|usd|cny|eur|jpy|gbp|hkd/i.test(query),
  async search(query) {
    const pair = parseCurrencyPair(query);
    const end = new Date();
    const start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
    const formatDate = (date: Date) => date.toISOString().slice(0, 10);

    const response = await fetch(
      `https://api.frankfurter.dev/v1/${formatDate(start)}..${formatDate(end)}?base=${pair.from}&symbols=${pair.to}`,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) throw new Error(`Frankfurter 请求失败: HTTP ${response.status}`);
    const item = mapFrankfurterRates(await response.json(), pair);
    return item ? [item] : [];
  },
};

export interface CurrencyPair {
  from: string;
  to: string;
  fromLabel: string;
  toLabel: string;
}

export function parseCurrencyPair(query: string): CurrencyPair {
  const hits = CURRENCIES.map((currency) => {
    const index = query.search(currency.regex);
    return { ...currency, index };
  })
    .filter((currency) => currency.index >= 0)
    .sort((a, b) => a.index - b.index);

  if (hits.length >= 2) {
    const from = hits[0]!;
    const to = hits[1]!;
    return { from: from.code, to: to.code, fromLabel: from.label, toLabel: to.label };
  }
  if (hits.length === 1) {
    const only = hits[0]!;
    if (only.code === 'CNY') {
      return { from: 'CNY', to: 'USD', fromLabel: '人民币', toLabel: '美元' };
    }
    return { from: only.code, to: 'CNY', fromLabel: only.label, toLabel: '人民币' };
  }
  return { from: 'USD', to: 'CNY', fromLabel: '美元', toLabel: '人民币' };
}

export function mapFrankfurterRates(payload: unknown, pair: CurrencyPair): DataItem | null {
  const data = payload as FrankfurterResponse | null;
  const rates = data?.rates ?? {};
  const points = Object.entries(rates)
    .map(([date, rate]) => ({ date, value: rate[pair.to] }))
    .filter((point): point is { date: string; value: number } => typeof point.value === 'number')
    .sort((a, b) => a.date.localeCompare(b.date));

  if (points.length < 2) return null;

  const values = points.map((point) => point.value);
  const latest = points[points.length - 1]!;
  return {
    intent: 'data',
    id: `frankfurter-${pair.from}-${pair.to}-${latest.date}`,
    title: `${pair.fromLabel}兑${pair.toLabel}汇率（近 ${points.length} 个交易日）`,
    url: 'https://www.frankfurter.dev/',
    source: 'Frankfurter（欧洲央行参考汇率）',
    provider: 'frankfurter',
    data: {
      kind: 'chart',
      chartType: 'line',
      labels: points.map((point) => point.date.slice(5)),
      series: [{ name: `${pair.from}/${pair.to}`, values }],
    },
    summary: `最新 ${formatCompact(latest.value)}（${latest.date}）`,
  };
}
