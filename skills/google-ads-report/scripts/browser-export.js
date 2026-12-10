// 在 Codex Chrome 浏览器会话中加载本文件，传入已选定的 Tab。
let googleAdsExport = (() => {
  const templates = {
    campaign: /^成效摘要 廣告活動成效/,
    ad_group: /^成效摘要 廣告群組成效/,
    creative: /^廣告和素材資源 廣告成效/,
    keyword: /^成效摘要 搜尋關鍵字/,
    audience: /^成效摘要 目標對象 查看/,
  };
  const templateNames = {
    campaign:'廣告活動成效',ad_group:'廣告群組成效',creative:'廣告成效',
    keyword:'搜尋關鍵字',audience:'目標對象',
  };
  const native = {
    age: { route: '/aw/demographics', tab: '年齡', toolbar: '年齡的主要工具列' },
    gender: { route: '/aw/demographics', tab: '性別', toolbar: '性別的主要工具列' },
    geo_target: { section: '目標對象、關鍵字和內容', menu: '地區', tab: '地區', toolbar: '地區的主要工具列' },
    device: { section: '洞察與報表', menu: '廣告顯示時間和位置', tab: '裝置', toolbar: '裝置的主要工具列' },
    placement: { section: '洞察與報表', menu: '廣告顯示時間和位置', tab: '廣告顯示位置', toolbar: '廣告顯示位置的主要工具列' },
  };
  const reports = [...Object.keys(templates), ...Object.keys(native)];
  const english = {
    campaign: 'Campaign performance',
    ad_group: 'Ad group performance',
    creative: 'Ads performance',
    keyword: 'Search keyword',
    audience: 'Audiences',
    age: 'Age',
    gender: 'Gender',
    geo_target: 'Locations',
    device: 'Devices',
    placement: 'Where ads showed',
  };
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const clickOptions = {timeout: 10000};
  const scopeKeys = ['ocid', 'ascid', 'euid', '__u', '__c', 'uscid', 'authuser', 'workspaceId'];

  function localDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error('日期须为 YYYY-MM-DD');
    }
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== value) {
      throw new Error('日期无效：' + value);
    }
    return value;
  }

  // 日期控件会省略相同的结束年份或月份，展开后再与请求比较。
  function displayedDates(label) {
    const start = label.match(/(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/);
    if (!start) return englishDates(label);
    const [,year,month,day] = start;
    const first = iso(year,month,day);
    const remainder = label.slice(start.index + start[0].length);
    const end = remainder.match(/^\s*[-–—至到]\s*(?:(\d{4})年\s*)?(?:(\d{1,2})月\s*)?(\d{1,2})日/);
    if (!end) return /^\s*[-–—至到]/.test(remainder) ? [] : [first,first];
    return [first,iso(end[1] || year,end[2] || month,end[3])];
  }

  function englishDates(label) {
    const dateLabel = label.replace(/\s+(?:Select a date range|Not applicable).*$/i, '').trim();
    const monthFirst = dateLabel.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?(?:\s*[-–—]\s*(?:([A-Za-z]+)\.?\s+)?(\d{1,2})(?:,?\s+(\d{4}))?)?$/);
    const dayFirst = dateLabel.match(/^(\d{1,2})(?:\s+([A-Za-z]+)\.?)?(?:\s+(\d{4}))?(?:\s*[-–—]\s*(\d{1,2})(?:\s+([A-Za-z]+)\.?)?(?:\s+(\d{4}))?)?$/);
    if (!monthFirst && !dayFirst) return [];
    const [, fromMonth, fromDay, fromYear, toMonth, toDay, toYear] = monthFirst ||
      [null, dayFirst[2], dayFirst[1], dayFirst[3], dayFirst[5], dayFirst[4], dayFirst[6]];
    const first = months.indexOf((fromMonth || toMonth || '').slice(0, 3)) + 1;
    const last = toMonth ? months.indexOf(toMonth.slice(0, 3)) + 1 : first;
    return (fromYear || toYear) && first && last
      ? [iso(fromYear || toYear, first, fromDay), iso(toYear || fromYear, last, toDay || fromDay)]
      : [];
  }

  function iso(year,month,day) {
    return [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  }

  function accountFrom(snapshot) {
    const snapshotLines = snapshot.split('\n');
    const banner = snapshotLines.findIndex(line => /^- banner:/.test(line));
    if (banner < 0) return null;
    const lines = snapshotLines.slice(banner+1);
    const nextRoot = lines.findIndex(line => line.startsWith('- '));
    const block = lines.slice(0,nextRoot < 0 ? lines.length : nextRoot).join('\n');
    const ids = [...new Set(block.match(/\b\d{3}-\d{3}-\d{4}\b/g) || [])];
    return ids.length === 1 ? ids[0] : null;
  }

  function previousMonth(timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'numeric'})
      .formatToParts(new Date());
    const year = Number(parts.find(part => part.type === 'year').value);
    const month = Number(parts.find(part => part.type === 'month').value);
    return [new Date(Date.UTC(year,month-2,1)),new Date(Date.UTC(year,month-1,0))]
      .map(date => date.toISOString().slice(0,10));
  }

  function create(tab, request) {
    const customerId = request.customerId;
    if (!/^\d{3}-\d{3}-\d{4}$/.test(customerId)) throw new Error('缺少明确的 Customer ID');
    const start = localDate(request.start);
    const end = localDate(request.end);
    if (start > end) throw new Error('开始日期晚于结束日期');
    const recoverDownload = request.recoverDownload;
    if (recoverDownload !== undefined && typeof recoverDownload !== 'function') {
      throw new Error('恢复下载需要传入文件校验函数');
    }
    const p = tab.playwright;
    const role = (kind,name) => p.getByRole(kind,{name,exact:typeof name==='string'});
    const picker = role('button',/^(?:\d{4}年.*(?:選取日期範圍|不適用)|(?:[A-Za-z]+\.? \d{1,2}|\d{1,2} ).*(?:Select a date range|Not applicable))/);
    const completed = new Map();
    const pending = new Map();
    const useLastMonth = request.accountTimezone &&
      previousMonth(request.accountTimezone).join('/') === start + '/' + end;
    let tabAccountContext;
    let language;
    let running = false;

    async function verifyUrl() {
      const url = new URL(await tab.url());
      if (url.protocol !== 'https:' || url.hostname !== 'ads.google.com' || !url.pathname.startsWith('/aw/')) {
        throw new Error('请在已授权标签页打开目标 Google Ads 客户账户');
      }
      if (!url.searchParams.get('ocid') || tabAccountContext &&
          url.searchParams.get('ocid') !== tabAccountContext.searchParams.get('ocid')) {
        throw new Error('Google Ads 账户页面上下文已变化');
      }
      return url;
    }

    async function verifyAccount() {
      const url = await verifyUrl();
      // 紧凑版英文横幅会隐藏账户标签，但仍保留当前账户切换器的标题。
      const header = await p.evaluate(() => ({
        lang: document.documentElement.lang,
        titles: Array.from(document.querySelectorAll('[role="banner"] account-ids [title]'))
          .map(element => element.getAttribute('title')),
      }));
      const ids = [...new Set(header.titles.flatMap(title => title.match(/\b\d{3}-\d{3}-\d{4}\b/g) || []))];
      const found = ids.length === 1 ? ids[0] : accountFrom(await p.domSnapshot());
      if (found !== customerId) throw new Error('账户核对失败。预期 ' + customerId + '，页面显示 ' + (found || '未确认'));
      if (!tabAccountContext) tabAccountContext = url;
      if (/^en(?:-|$)/i.test(header.lang)) language = 'en';
      else if (/^zh-(?:TW|HK|Hant)(?:-|$)/i.test(header.lang)) language = 'zh-Hant';
      else throw new Error('无法识别支持的界面语言：' + header.lang);
      return url;
    }

    async function goKnownRoute(route) {
      const current = await verifyUrl();
      if (current.pathname === route) return;
      // 使用同一已核对账户的浏览器导航参数，避免带入另一报表的筛选与列配置。
      const target = new URL(route,current.origin);
      for (const key of scopeKeys) {
        const value = current.searchParams.get(key) || tabAccountContext.searchParams.get(key);
        if (value) target.searchParams.set(key,value);
      }
      await tab.goto(target.href);
      await role('banner').waitFor({state:'visible',timeout:12000});
    }

    async function isRequestedRange() {
      const label = await picker.getAttribute('aria-label', clickOptions);
      return displayedDates(label || '').join('/') === start + '/' + end;
    }

    async function ensureDate() {
      if (await isRequestedRange()) return;
      const en = language === 'en';
      if (useLastMonth) {
        if ((await picker.getAttribute('aria-expanded', clickOptions)) !== 'true') await picker.click(clickOptions);
        const editorPreset = role('option', en ? 'Last month' : '上個月');
        const nativePreset = role('menuitemradio', en ? 'Last month' : '上個月');
        const preset = editorPreset.or(nativePreset);
        await preset.waitFor({state:'visible', ...clickOptions});
        // 展开日期菜单后重新读取页面，避免预设控件仍在移动时点击。
        await p.domSnapshot();
        const oldLabel = await picker.getAttribute('aria-label', clickOptions);
        await preset.click(clickOptions);
        const escapedLabel = oldLabel.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
        const changed = picker.and(role('button', new RegExp('^(?!' + escapedLabel + '$)')));
        await changed.waitFor({state:'visible', ...clickOptions}).catch(() => {});
        if (await isRequestedRange()) return;
      }
      // 自订日期依赖 Google Ads 的界面控件。日期不符时留在当前页，等待用户应用后重新核对。
      throw new Error('页面未显示指定日期，请在当前报表应用 ' + start + ' 至 ' + end + ' 后继续');
    }

    function downloadControls(id) {
      const en = language === 'en';
      const download = en ? 'Download' : '下載';
      const name = en ? english[id] : templateNames[id] || native[id].tab;
      if (Object.hasOwn(templates,id)) return {
        ready:role('heading',name),button:role('button',download),
        option:role('listitem').filter({hasText:/^\s*\.csv\s*$/}),
      };
      const toolbar = role('region',en ? 'Primary toolbelt for ' + name : native[id].toolbar);
      return {ready:toolbar,button:toolbar.getByRole('button',{name:download,exact:true}),
        option:role('menuitem','.csv')};
    }

    async function openReport(id) {
      const en = language === 'en';
      if (Object.hasOwn(templates,id)) {
        const url = new URL(await tab.url());
        const close = role('banner').getByRole('button',{name:en ? 'Close' : '關閉',exact:true});
        if (url.pathname === '/aw/reporteditor/view' && await close.isVisible()) {
          await close.click(clickOptions);
        } else {
          await goKnownRoute('/aw/reporteditor');
        }
        const prefix = id === 'creative' ? 'Ads and assets' : 'Performance summary';
        await role('button',en ? new RegExp('^' + prefix + ' ' + english[id] + ' ') : templates[id]).click(clickOptions);
        return;
      }
      const config = native[id];
      const view = role('tab',en ? english[id] : config.tab);
      if (config.route) {
        await goKnownRoute(config.route);
      } else if (!(await view.isVisible())) {
        const menu = role('menuitem',en
          ? id === 'geo_target' ? 'Locations' : 'When and where ads showed'
          : config.menu);
        if (!(await menu.isVisible())) {
          const section = role('menuitem',en
            ? id === 'geo_target' ? 'Audiences, keywords, and content' : 'Insights and reports'
            : config.section);
          if (!(await section.isVisible())) await goKnownRoute('/aw/reporteditor');
          await section.click(clickOptions);
        }
        await menu.click(clickOptions);
      }
      await view.waitFor({state:'visible', ...clickOptions});
      if ((await view.getAttribute('aria-selected',clickOptions)) !== 'true') await view.click(clickOptions);
    }

    async function awaitDownload(event, attempt) {
      const controller = new AbortController();
      const fromBrowser = event.then(async file => {
        if (controller.signal.aborted) throw new Error('已通过本地文件确认下载');
        const path = await file.path({timeout:20000});
        if (!path) throw new Error('浏览器未返回下载文件路径');
        return {path,extractedAt:new Date().toISOString(),source:'browser'};
      });
      if (!recoverDownload) return fromBrowser;
      const fromDisk = Promise.resolve().then(async () => {
        const entry = await recoverDownload({customerId,start,end,reports:[attempt]},controller.signal);
        if (entry?.status !== 'downloaded' || entry.id !== attempt.id || !entry.path || !entry.extractedAt) {
          throw new Error(entry?.reason || '未找到唯一且通过校验的本地 CSV');
        }
        return {path:entry.path,extractedAt:entry.extractedAt,source:'disk'};
      });
      try {
        // 任一路确认文件即可继续，另一路失败不能提前中止下载。
        return await Promise.any([fromBrowser,fromDisk]);
      } catch ({errors}) {
        throw new Error(errors.map(error => String(error.message || error)).join('；'));
      } finally {
        controller.abort();
      }
    }

    async function runOne(id) {
      let step = '核对输入和账户';
      try {
        if (!reports.includes(id)) throw new Error('不支持的报表：' + id);
        if (completed.has(id)) return completed.get(id);
        if (pending.has(id)) return pending.get(id);
        if (!tabAccountContext) await verifyAccount();
        else await verifyUrl();
        step = '打开报表';
        const download = downloadControls(id);
        const onEditorView = new URL(await tab.url()).pathname === '/aw/reporteditor/view';
        if ((Object.hasOwn(templates,id) && !onEditorView) || !(await download.ready.isVisible())) {
          await openReport(id);
        }
        await download.ready.waitFor({state:'visible',timeout:8000});
        await verifyAccount();
        const en = language === 'en';
        const intros = role('dialog', en ? /^Report generator(?: updates)?$/i : /^報表產生器/);
        for (const intro of await intros.all()) {
          const dismiss = intro.getByRole('button',{name:en ? 'Dismiss' : /^(?:關閉|略過)$/,exact:true});
          if (await dismiss.isVisible()) await dismiss.click(clickOptions);
        }
        step = '设置和核对日期';
        await ensureDate();
        step = '打开 CSV 下载菜单';
        const dialog = role('dialog',en ? 'Download' : '下載');
        const choice = download.option.or(dialog);
        if (!(await choice.isVisible())) await download.button.click(clickOptions);
        await choice.waitFor({state:'visible', ...clickOptions});
        const hasDialog = await dialog.isVisible();
        const isEditor = Object.hasOwn(templates,id);
        const nativeLabel = isEditor ? null : download.option.getByText('.csv',{exact:true});
        if (!hasDialog) {
          if (!(await download.option.isEnabled())) throw new Error('CSV 选项不可用');
          // 列表视图的菜单项不可聚焦，定位其内部标签并确认鼠标能命中它。
          if (nativeLabel) {
            await nativeLabel.waitFor({state:'visible', ...clickOptions});
            const deadline = Date.now() + clickOptions.timeout;
            const isClickable = element => {
              const bounds = element.getBoundingClientRect();
              return element.contains(document.elementFromPoint(
                bounds.left + bounds.width / 2, bounds.top + bounds.height / 2
              ));
            };
            while (!(await nativeLabel.evaluate(isClickable))) {
              if (Date.now() >= deadline) throw new Error('CSV 标签仍被菜单遮挡');
            }
          }
        }
        const sheetsDialog = role('dialog',en ? /^Download to Google Sheets$/i : '下載到 Google 試算表');
        const event = p.waitForEvent('download',{timeout:recoverDownload ? 15000 : 50000});
        event.catch(() => {});
        step = '下载 CSV';
        const requestedAt = new Date().toISOString();
        const attempt = {id,status:'download_pending',requestedAt,language};
        if (!hasDialog) {
          pending.set(id,attempt);
          // 键盘直接激活已定位的 CSV 选项，避免菜单移动时点到相邻项目。
          if (isEditor) {
            await download.option.press('Enter',clickOptions);
          } else {
            await nativeLabel.click(clickOptions);
          }
          // 点击后检查已打开的对话框，避免并发等待占住浏览器对下载事件的响应。
          if (await sheetsDialog.isVisible()) {
            await sheetsDialog.getByRole('button',{name:en ? 'Cancel' : '取消',exact:true}).click(clickOptions);
            throw new Error('CSV 点击后打开了 Google 试算表，已关闭弹窗');
          }
        }
        if (hasDialog || await dialog.isVisible()) {
          const excel = dialog.getByRole('button',{name:'Excel .csv',exact:true});
          if (await excel.isVisible()) {
            await excel.click(clickOptions);
            await role('option','.csv').click(clickOptions);
          }
          // 此处只确认文件导出，保留标题和总计，保持「保存为报表」未选中。
          attempt.requestedAt = new Date().toISOString();
          pending.set(id,attempt);
          await dialog.getByRole('button',{name:en ? 'Download' : '下載',exact:true}).click(clickOptions);
        }
        step = '取得本地下载文件';
        const file = await awaitDownload(event,attempt);
        const result = {...file,id,status:'downloaded',language};
        pending.delete(id);
        completed.set(id,result);
        return result;
      } catch (error) {
        if (pending.has(id)) {
          const result = {...pending.get(id),step,reason:String(error.message || error).split('\n')[0]};
          pending.set(id,result);
          return result;
        }
        return {id,status:'unavailable',step,reason:String(error.message || error).split('\n')[0]};
      }
    }

    async function runBatch(ids = reports, {resume = [], force = false, limit = ids.length, onResult} = {}) {
      if (running) throw new Error('此标签页已有导出任务');
      if (!Array.isArray(ids) || !Number.isInteger(limit) || limit < 1 ||
          ids.some(id => !reports.includes(id)) || new Set(ids).size !== ids.length) {
        throw new Error('报表清单或本批上限无效');
      }
      running = true;
      const startedAt = Date.now();
      const results = [];
      try {
        await verifyAccount();
        const reusable = new Map(resume.filter(entry => entry.status === 'downloaded').map(entry => [entry.id, entry]));
        for (const entry of resume.filter(item => item.status === 'download_pending')) {
          pending.set(entry.id,entry);
        }
        let attempts = 0;
        for (const id of reports.filter(id => ids.includes(id))) {
          const saved = !force && (reusable.get(id) || completed.get(id));
          if (!saved && attempts >= limit) break;
          if (force) completed.delete(id);
          if (!saved) attempts += 1;
          const reportStartedAt = Date.now();
          const result = saved || {...await runOne(id), elapsedMs:Date.now() - reportStartedAt};
          results.push(result);
          if (onResult) await onResult(result);
          if (result.status === 'download_pending' || /核对日期|账户/.test(result.step || '')) break;
        }
        return {language, elapsedMs:Date.now() - startedAt, reports:results};
      } finally {
        running = false;
      }
    }

    function resolvePending(id, recovered) {
      if (running || !pending.has(id)) throw new Error('无可处理的待确认下载');
      if (recovered && (recovered.id !== id || recovered.status !== 'downloaded' || !recovered.path)) {
        throw new Error('恢复记录无效');
      }
      if (recovered) completed.set(id,recovered);
      pending.delete(id);
    }

    return Object.freeze({verifyAccount,runOne,runBatch,resolvePending});
  }

  return Object.freeze({create,reports,displayedDates,accountFrom});
})();
