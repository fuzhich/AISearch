import type { ChartType, DataItem } from '../../types';
import type { SearchBackend } from '../types';
import { formatCompact } from '../format';

export interface CountryOption {
  code: string;
  label: string;
  regex: RegExp;
}

export interface IndicatorOption {
  id: string;
  label: string;
  unit: string;
  chartType: ChartType;
  regex: RegExp;
}

const COUNTRIES: CountryOption[] = [
  { code: 'CN', label: '中国', regex: /中国|国内|china|\bcn\b/i },
  { code: 'US', label: '美国', regex: /美国|united states|\bus\b|usa/i },
  { code: 'JP', label: '日本', regex: /日本|japan/i },
  { code: 'DE', label: '德国', regex: /德国|germany/i },
  { code: 'IN', label: '印度', regex: /印度|india/i },
  { code: 'GB', label: '英国', regex: /英国|united kingdom|\buk\b/i },
  { code: 'FR', label: '法国', regex: /法国|france/i },
  { code: 'KR', label: '韩国', regex: /韩国|korea/i },
  { code: 'WLD', label: '世界', regex: /世界|全球|world/i },
];

const INDICATORS: IndicatorOption[] = [
  {
    id: 'NY.GDP.PCAP.CD',
    label: '人均 GDP（现价美元）',
    unit: '美元',
    chartType: 'area',
    regex: /人均.*(gdp|收入)|(gdp|收入).*人均/i,
  },
  {
    id: 'NY.GDP.MKTP.CD',
    label: 'GDP（现价美元）',
    unit: '美元',
    chartType: 'area',
    regex: /gdp|国内生产总值/i,
  },
  { id: 'SP.POP.TOTL', label: '人口', unit: '人', chartType: 'area', regex: /人口/ },
  {
    id: 'FP.CPI.TOTP.ZG',
    label: '通胀率（年 %）',
    unit: '%',
    chartType: 'bar',
    regex: /通胀|cpi|消费价格/i,
  },
  { id: 'SL.UEM.TOTL.ZS', label: '失业率', unit: '%', chartType: 'bar', regex: /失业/ },
];

export const worldBankBackend: SearchBackend = {
  id: 'worldbank',
  label: '世界银行数据',
  supportedIntents: ['data'],
  test: (query) =>
    /gdp|国内生产总值|人均.*(gdp|收入)|人口|通胀|cpi|消费价格|失业|世界银行/i.test(query),
  async search(query) {
    const country = COUNTRIES.find((item) => item.regex.test(query)) ?? COUNTRIES[0]!;
    const indicator = INDICATORS.find((item) => item.regex.test(query)) ?? INDICATORS[1]!;
    const currentYear = new Date().getFullYear();
    const url = `https://api.worldbank.org/v2/country/${country.code}/indicator/${indicator.id}?format=json&per_page=100&date=${currentYear - 24}:${currentYear}`;

    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`世界银行请求失败: HTTP ${response.status}`);
    const item = mapWorldBankRows(await response.json(), country, indicator);
    return item ? [item] : [];
  },
};

export function mapWorldBankRows(
  payload: unknown,
  country: CountryOption,
  indicator: IndicatorOption,
): DataItem | null {
  const rows = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
  const points = rows
    .map((row: { date?: string; value?: number | null }) => ({
      year: String(row?.date ?? ''),
      value: row?.value,
    }))
    .filter(
      (point): point is { year: string; value: number } =>
        /^\d{4}$/.test(point.year) && typeof point.value === 'number',
    )
    .sort((a, b) => a.year.localeCompare(b.year))
    .slice(-24);

  if (points.length < 2) return null;

  const latest = points[points.length - 1]!;
  const firstYear = points[0]!.year;
  const unitSuffix = indicator.unit === '%' ? '' : ` ${indicator.unit}`;

  return {
    intent: 'data',
    id: `worldbank-${country.code}-${indicator.id}`,
    title: `${country.label}${indicator.label}（${firstYear}-${latest.year}）`,
    url: `https://data.worldbank.org/indicator/${indicator.id}?locations=${country.code}`,
    source: '世界银行开放数据',
    provider: 'worldbank',
    data: {
      kind: 'chart',
      chartType: indicator.chartType,
      labels: points.map((point) => point.year),
      series: [{ name: indicator.label, values: points.map((point) => point.value) }],
      unit: indicator.unit,
    },
    summary: `最新 ${latest.year}：${formatCompact(latest.value)}${unitSuffix}`,
  };
}
