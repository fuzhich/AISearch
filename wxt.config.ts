import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'AISearch',
    description: '意图驱动的搜索结果统一渲染层',
    permissions: ['storage'],
    optional_host_permissions: ['<all_urls>'],
    host_permissions: [
      'https://cn.bing.com/*',
      'https://www.bing.com/*',
      'https://api.bilibili.com/*',
      'https://api.pexels.com/*',
      'https://api.deepseek.com/*',
      'https://api.audius.co/*',
      'https://restapi.amap.com/*',
      'https://api.frankfurter.dev/*',
      'https://geocoding-api.open-meteo.com/*',
      'https://api.open-meteo.com/*',
      'https://api.worldbank.org/*',
      'https://open.bigmodel.cn/*',
      'https://dashscope.aliyuncs.com/*',
      'https://api.openai.com/*',
    ],
  },
});
