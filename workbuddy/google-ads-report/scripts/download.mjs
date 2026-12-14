import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import exporter from './browser-export.mjs';
import { createDiskRecovery } from './disk-recovery.mjs';

const archiveScript = fileURLToPath(new URL('./archive_reports.py', import.meta.url));
const metricsScript = fileURLToPath(new URL('./metric_defaults.py', import.meta.url));
const readJson = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));

const localAppData = process.env.LOCALAPPDATA || homedir();
const settingsFile = join(localAppData, 'WorkBuddy-Google-Ads', 'extension-settings.json');

export function extensionSettings(settings, customerId) {
  const profile = settings.chromeProfile ?? 'Default';
  if (typeof profile !== 'string' || !/^(Default|Profile \d+)$/.test(profile)) {
    throw new Error('chromeProfile 应填 Chrome 配置目录名，例如 Default 或 Profile 1。');
  }
  const token = typeof settings.token === 'string'
    ? settings.token.trim().replace(/^PLAYWRIGHT_MCP_EXTENSION_TOKEN=/, '').trim()
    : '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new Error('请让 WorkBuddy 重新打开配置页面，粘贴 Playwright 扩展 Manage clients 页面复制的令牌。');
  }
  let account;
  try {
    account = new URL(settings.accounts?.[customerId]);
  } catch {
    throw new Error('请在本机配置的 accounts 中添加子账户 ' + customerId + ' 的 Google Ads 入口。');
  }
  if (account.origin !== 'https://ads.google.com' || account.username || account.password ||
      !account.pathname.startsWith('/aw/') || !/^\d+$/.test(account.searchParams.get('ocid') ?? '')) {
    throw new Error('账户入口须是已登录的 Google Ads 子账户网址，并包含 ocid。');
  }
  account.pathname = '/aw/overview';
  account.hash = '';
  return { profile, account, token, endpoint: 'extension://chrome/' + encodeURIComponent(profile) };
}

function chromeDownloadDirectory(profile) {
  const preferences = join(localAppData, 'Google', 'Chrome', 'User Data', profile, 'Preferences');
  if (existsSync(preferences)) {
    const directory = readJson(preferences).download?.default_directory;
    if (directory) return directory;
  }
  return join(homedir(), 'Downloads');
}

function checkpoint(python, args, batch) {
  const result = spawnSync(python, ['-X', 'utf8', archiveScript, ...args], {
    encoding: 'utf8', input: batch && JSON.stringify(batch), windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || '归档脚本执行失败');
}

export function browserTab(page) {
  return {
    url: () => page.url(),
    goto: url => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }),
    playwright: {
      evaluate: page.evaluate.bind(page),
      locator: page.locator.bind(page),
      getByRole: page.getByRole.bind(page),
      getByText: page.getByText.bind(page),
      domSnapshot: () => page.locator('body').ariaSnapshot({ timeout: 4000 }),
    },
  };
}

async function openAccount(tab, account, request) {
  const browser = browserTab(tab);
  await browser.goto(account.href);
  const run = exporter.create(browser, request);
  const deadline = Date.now() + 15000;
  do {
    if (!tab.url().startsWith('https://ads.google.com/aw/')) {
      throw new Error('请先在所配置的日常 Chrome 中登录 Google Ads，再重新运行。');
    }
    try {
      await run.verifyAccount();
      return run;
    } catch (error) {
      if (error.message.startsWith('无法识别支持的界面语言') || Date.now() >= deadline) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  } while (true);
}

async function main() {
  const [requestPath, workspaceArg] = process.argv.slice(2);
  if (!requestPath || !workspaceArg) throw new Error('用法：node download.mjs request.json 工作区');
  const request = readJson(requestPath);
  const { customerId, start, end, granularity = 'range', reportIds, csvOnly = false,
    accountTimezone = '', currency = '' } = request;
  exporter.create({ playwright: { getByRole() {} } }, request);
  if (!Array.isArray(reportIds) || !reportIds.length || new Set(reportIds).size !== reportIds.length ||
      reportIds.some(id => !exporter.reports.includes(id))) throw new Error('报表清单无效');
  let settings;
  try {
    settings = readJson(settingsFile);
  } catch {
    throw new Error('请先让 WorkBuddy 打开 Google Ads 报表的首次配置页面。');
  }
  const { account, endpoint, profile, token } = extensionSettings(settings, customerId);
  const python = request.python ?? settings.python ?? 'python';
  const pythonCheck = spawnSync(python, ['-c', csvOnly
    ? 'import sys; assert sys.version_info >= (3, 11)'
    : 'import sys; assert sys.version_info >= (3, 11); import openpyxl'], { windowsHide: true });
  if (pythonCheck.status !== 0) throw new Error('请重新打开 setup.cmd 检查 Python 和 Excel 依赖。');
  const preferences = spawnSync(python, ['-X', 'utf8', metricsScript, 'workbuddy'], {
    encoding: 'utf8', windowsHide: true,
  });
  if (preferences.status !== 0) throw new Error('无法读取本机 Google Ads 默认指标清单。');
  const saved = JSON.parse(preferences.stdout);
  request.metricsByReport = Object.fromEntries(exporter.reports.map(id => [
    id, [...(saved[id] ?? []), ...(request.metricsByReport?.[id] ?? [])],
  ]));
  let chromium;
  try {
    ({ chromium } = settings.runtime
      ? createRequire(join(settings.runtime, 'package.json'))('playwright-core')
      : await import('playwright-core'));
  } catch {
    throw new Error('请重新打开 setup.cmd 准备本机 Playwright 依赖。');
  }
  const chromeDownloads = request.downloads ?? settings.downloads ?? chromeDownloadDirectory(profile);
  if (typeof chromeDownloads !== 'string' || !isAbsolute(chromeDownloads) ||
      !statSync(chromeDownloads, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('请在 chrome://settings/downloads 查看下载位置，并传入 downloads 的绝对路径。');
  }
  const recoverDownload = createDiskRecovery({ python, downloads: chromeDownloads });
  // 筛选或指标改变时，不能复用之前导出的 CSV。
  const selection = JSON.stringify(exporter.reportOptions(request));
  const selectionKey = createHash('sha256').update(selection).digest('hex').slice(0,24);
  const key = [customerId, start, end, granularity, ...[...reportIds].sort(), selectionKey].join('_');
  const task = resolve(workspaceArg, 'google-ads-exports', key);
  const downloads = join(task, 'downloads');
  const manifestPath = join(task, 'checkpoint.json');
  mkdirSync(downloads, { recursive: true });
  const manifest = { customerId, start, end, granularity, reportIds, accountTimezone, currency,
    selection, campaignFilters: request.campaignFilters };
  const store = item => checkpoint(python, ['-', '--checkpoint', manifestPath], {
    ...manifest, reports: [item],
  });

  console.log('正在通过 Playwright 扩展连接已配置的 Chrome。');
  let browser;
  try {
    browser = await chromium.connectOverCDP(endpoint, {
      noDefaults: true,
      timeout: 35000,
      headers: {
        'x-playwright-extension-token': token,
        'x-playwright-extension-client-name': 'WorkBuddy Google Ads Reports',
        'x-playwright-extension-background': 'true',
        'x-playwright-extension-close-tabs-on-disconnect': 'true',
      },
    });
  } catch {
    throw new Error('Playwright 扩展连接失败。请核对扩展版本、本机令牌和 Chrome 配置。');
  }
  const ownedTabs = [];
  try {
    let resume = [];
    if (existsSync(manifestPath)) {
      checkpoint(python, [manifestPath, '--checkpoint', manifestPath]);
      resume = readJson(manifestPath).reports;
      if (request.retryPending === true) {
        resume = resume.map(item => item.status === 'download_pending'
          ? { ...item, status: 'unavailable', reason: '已确认需重新发起下载' }
          : item);
        for (const item of resume.filter(item => item.reason === '已确认需重新发起下载')) store(item);
      }
    }
    const ids = reportIds.filter(id => id !== 'keyword' || request.searchConfirmed === true);
    if (ids.length !== reportIds.length && !resume.some(item => item.id === 'keyword')) {
      store({
        id: 'keyword', status: 'unavailable', reason: '请求范围内的 Search 广告活动尚未确认',
        ...(granularity === 'day' && { start, end, daySegment: start !== end }),
      });
    }
    if (ids.length) {
      const context = browser.contexts()[0];
      const first = context.pages().find(page => page.url() === 'about:blank') ?? await context.newPage();
      ownedTabs.push(first);
      const reportRequest = { ...request, recoverDownload };
      const workers = [await openAccount(first, account, reportRequest)];
      const editor = new Set(['campaign', 'ad_group', 'creative', 'keyword', 'audience']);
      const pending = ids.filter(id => !resume.some(item => item.id === id && item.status === 'downloaded' &&
        (granularity !== 'day' || item.start === start && item.end === end)));
      if (pending.some(id => editor.has(id)) && pending.some(id => !editor.has(id))) {
        try {
          const second = await context.newPage();
          ownedTabs.push(second);
          workers.push(await openAccount(second, account, reportRequest));
        } catch {
          console.log('第二个报表标签页不可用，继续在第一个标签页下载。');
        }
      }
      const result = await exporter.runParallel(workers, ids, { resume, onResult(item) {
        if (item.status === 'downloaded' && item.source === 'disk') {
          const path = join(downloads, randomUUID() + '.csv');
          copyFileSync(item.path, path);
          item = { ...item, path };
        }
        store(item);
        console.log(JSON.stringify({ id: item.id, status: item.status, reason: item.reason }));
      } });
      if (result.fallbackReason) console.log('第二个报表标签页核验未通过，已回退到单页。');
      for (const group of result.groups) {
        if (group.status === 'rejected') {
          console.error('报表组运行失败：' + group.ids.join(', ') + '。' + String(group.reason?.message ?? '').split('\n')[0]);
        } else if (group.value.more) {
          console.log('本次有待确认或未完成的报表：' + group.ids.join(', '));
        }
      }
      if (!existsSync(manifestPath)) throw new Error('没有可归档的下载记录。');
    }
    const output = join(task, 'output-' + randomUUID());
    checkpoint(python, [manifestPath, output, ...(csvOnly ? ['--csv-only'] : [])]);
    console.log(JSON.stringify({ output, status: join(output, 'download-status.json'), checkpoint: manifestPath }));
  } finally {
    await Promise.allSettled(ownedTabs.map(tab => tab.close()));
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
