import type { DataItem } from '../../types';
import type { SearchBackend } from '../types';

interface GeoResponse {
  results?: { name?: string; latitude?: number; longitude?: number }[];
}

interface ForecastResponse {
  daily?: {
    time?: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    precipitation_probability_max?: (number | null)[];
  };
}

export const openMeteoBackend: SearchBackend = {
  id: 'open-meteo',
  label: 'Open-Meteo 天气',
  supportedIntents: ['data'],
  test: (query) => /天气|气温|温度|降雨|下雨|预报|多少度/.test(query),
  async search(query) {
    const city = extractCity(query) || '上海';
    const geoResponse = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh`,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!geoResponse.ok) throw new Error(`天气城市解析失败: HTTP ${geoResponse.status}`);

    const geo = (await geoResponse.json()) as GeoResponse;
    const place = geo.results?.[0];
    if (!place || typeof place.latitude !== 'number' || typeof place.longitude !== 'number') {
      return [];
    }

    const forecastResponse = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!forecastResponse.ok) throw new Error(`天气请求失败: HTTP ${forecastResponse.status}`);

    const item = mapWeatherForecast(await forecastResponse.json(), place.name ?? city);
    return item ? [item] : [];
  },
};

export function extractCity(query: string): string {
  return query
    .replace(
      /今天|明天|后天|这周|本周|未来|一周|七天|7天|天气|气温|温度|降雨|下雨|预报|多少度|怎么样|如何|查询|查一下|的|吗|呢|啊|\s/g,
      '',
    )
    .trim();
}

export function mapWeatherForecast(payload: unknown, city: string): DataItem | null {
  const daily = (payload as ForecastResponse | null)?.daily;
  const times = daily?.time;
  if (!Array.isArray(times) || times.length === 0) return null;

  const maxValues = daily?.temperature_2m_max ?? [];
  const minValues = daily?.temperature_2m_min ?? [];
  const labels: string[] = [];
  const highs: number[] = [];
  const lows: number[] = [];

  times.forEach((time, index) => {
    const high = maxValues[index];
    const low = minValues[index];
    if (typeof high === 'number' && typeof low === 'number') {
      labels.push(String(time).slice(5));
      highs.push(high);
      lows.push(low);
    }
  });
  if (labels.length < 2) return null;

  const precipitation = daily?.precipitation_probability_max ?? [];
  const rain = precipitation.filter((value): value is number => typeof value === 'number');
  const maxRain = rain.length > 0 ? Math.max(...rain) : null;

  return {
    intent: 'data',
    id: `open-meteo-${city}`,
    title: `${city}未来 ${labels.length} 天天气`,
    url: 'https://open-meteo.com/',
    source: 'Open-Meteo（免费天气 API）',
    provider: 'open-meteo',
    data: {
      kind: 'chart',
      chartType: 'bar',
      labels,
      series: [
        { name: '最低温', values: lows },
        { name: '最高温', values: highs },
      ],
      unit: '°C',
    },
    summary: `最高 ${Math.max(...highs).toFixed(0)}°C，最低 ${Math.min(...lows).toFixed(0)}°C${
      maxRain !== null ? `，降雨概率最高 ${maxRain}%` : ''
    }`,
  };
}
