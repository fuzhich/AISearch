import { describe, expect, it } from 'vitest';
import {
  mapFrankfurterRates,
  parseCurrencyPair,
} from '../core/search/adapters/frankfurter';
import {
  extractCity,
  mapWeatherForecast,
} from '../core/search/adapters/open-meteo';
import {
  mapWorldBankRows,
  type CountryOption,
  type IndicatorOption,
} from '../core/search/adapters/worldbank';
import { formatCompact } from '../core/search/format';

describe('parseCurrencyPair', () => {
  it('识别两种货币并保持出现顺序', () => {
    const pair = parseCurrencyPair('美元兑人民币汇率');
    expect(pair).toMatchObject({ from: 'USD', to: 'CNY', fromLabel: '美元', toLabel: '人民币' });
  });

  it('只有一种货币时与人民币配对', () => {
    expect(parseCurrencyPair('欧元 汇率')).toMatchObject({ from: 'EUR', to: 'CNY' });
    expect(parseCurrencyPair('人民币 汇率')).toMatchObject({ from: 'CNY', to: 'USD' });
  });

  it('缺少货币时默认美元兑人民币', () => {
    expect(parseCurrencyPair('汇率走势')).toMatchObject({ from: 'USD', to: 'CNY' });
  });
});

describe('mapFrankfurterRates', () => {
  it('映射为折线图数据', () => {
    const item = mapFrankfurterRates(
      {
        base: 'USD',
        rates: {
          '2026-11-02': { CNY: 6.6483 },
          '2026-11-03': { CNY: 6.6723 },
          '2026-11-04': { CNY: 6.6723 },
        },
      },
      { from: 'USD', to: 'CNY', fromLabel: '美元', toLabel: '人民币' },
    );
    expect(item).not.toBeNull();
    const data = item!.data;
    expect(data.kind).toBe('chart');
    if (data.kind !== 'chart') throw new Error('expected chart');
    expect(data.chartType).toBe('line');
    expect(data.labels).toEqual(['11-02', '11-03', '11-04']);
    expect(data.series[0]!.values).toEqual([6.6483, 6.6723, 6.6723]);
    expect(item!.summary).toContain('6.67');
  });

  it('数据点不足返回 null', () => {
    expect(
      mapFrankfurterRates(
        { rates: { '2026-11-02': { CNY: 6.6 } } },
        { from: 'USD', to: 'CNY', fromLabel: '美元', toLabel: '人民币' },
      ),
    ).toBeNull();
  });
});

describe('天气适配器', () => {
  it('提取城市名', () => {
    expect(extractCity('上海明天天气怎么样')).toBe('上海');
    expect(extractCity('未来一周 北京 气温')).toBe('北京');
  });

  it('映射为柱状图数据', () => {
    const item = mapWeatherForecast(
      {
        daily: {
          time: ['2026-12-07', '2026-12-08', '2026-12-09'],
          temperature_2m_max: [22.9, 12.2, 10.3],
          temperature_2m_min: [11.7, 9.5, 7.1],
          precipitation_probability_max: [10, 30, 5],
        },
      },
      '上海',
    );
    expect(item).not.toBeNull();
    const data = item!.data;
    expect(data.kind).toBe('chart');
    if (data.kind !== 'chart') throw new Error('expected chart');
    expect(data.chartType).toBe('bar');
    expect(data.labels).toEqual(['12-07', '12-08', '12-09']);
    expect(data.series.map((series) => series.name)).toEqual(['最低温', '最高温']);
    expect(data.unit).toBe('°C');
    expect(item!.summary).toContain('降雨概率最高 30%');
  });
});

describe('mapWorldBankRows', () => {
  const country: CountryOption = { code: 'CN', label: '中国', regex: /中国/ };
  const indicator: IndicatorOption = {
    id: 'NY.GDP.MKTP.CD',
    label: 'GDP（现价美元）',
    unit: '美元',
    chartType: 'area',
    regex: /gdp/i,
  };

  it('按年份升序映射并过滤空值', () => {
    const item = mapWorldBankRows(
      [
        { page: 1 },
        [
          { date: '2024', value: 18729668435848 },
          { date: '2023', value: null },
          { date: '2022', value: 17963171407964 },
        ],
      ],
      country,
      indicator,
    );
    expect(item).not.toBeNull();
    const data = item!.data;
    expect(data.kind).toBe('chart');
    if (data.kind !== 'chart') throw new Error('expected chart');
    expect(data.chartType).toBe('area');
    expect(data.labels).toEqual(['2022', '2024']);
    expect(item!.summary).toContain('2024');
  });

  it('有效数据不足返回 null', () => {
    expect(mapWorldBankRows([{ page: 1 }, [{ date: '2024', value: 1 }]], country, indicator)).toBeNull();
  });
});

describe('formatCompact', () => {
  it('按量级缩写大数', () => {
    expect(formatCompact(18729668435848)).toBe('18.73 万亿');
    expect(formatCompact(24870000)).toBe('2487.0 万');
    expect(formatCompact(6.6483)).toBe('6.65');
  });
});
