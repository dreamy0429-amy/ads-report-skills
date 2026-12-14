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

  function shiftDate(value, days) {
    const date = new Date(value + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0,10);
  }

  function dateWindows(start, end, days) {
    const windows = [];
    for (let first = start; first <= end; first = shiftDate(first,days)) {
      const last = shiftDate(first,days - 1);
      windows.push([first,last < end ? last : end]);
    }
    return windows;
  }

  function reportKey({id,start,end,daySegment}) {
    return start ? [id,start,end,daySegment ? 'day' : 'range'].join('/') : id;
  }

  function previousMonth(timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'numeric'})
      .formatToParts(new Date());
    const year = Number(parts.find(part => part.type === 'year').value);
    const month = Number(parts.find(part => part.type === 'month').value);
    return [new Date(Date.UTC(year,month-2,1)),new Date(Date.UTC(year,month-1,0))]
      .map(date => date.toISOString().slice(0,10));
  }

  const metricAliases = [
    ['Impr.', 'Impressions', '曝光', '曝光次數', '展示次数'],
    ['Clicks', '點擊', '點擊次數', '点击次数'],
    ['CTR', 'Click-through rate', '點閱率', '点阅率', '点击率'],
    ['Cost', '費用', '费用'],
    ['Avg. CPC', 'Average CPC', '平均單次點擊出價', '平均單次點擊費用', '平均每次点击费用'],
    ['Conversions', '轉換', '轉換次數', '转化次数'],
    ['Cost / conv.', 'Cost per conversion', '單次轉換費用', '每次转化费用'],
    ['Conv. rate', 'Conversion rate', '轉換率', '转化率'],
    ['Conv. value', 'Conversion value', '轉換價值', '转化价值'],
    ['Conv. value / cost', 'Conversion value per cost', 'ROAS', '轉換價值/費用', '每次費用的轉換價值'],
    ['TrueView views', 'Views', 'Video views', 'TrueView 觀看次數', '觀看次數', '影片觀看次數'],
    ['TrueView view rate', 'View rate', 'TrueView 觀看率', '觀看率', '影片觀看率'],
    ['Avg. CPV', 'Average CPV', '平均單次觀看出價', '平均單次觀看費用', '平均每次观看费用'],
    ...[25, 50, 75, 100].map(percent => [
      'Video played to ' + percent + '%', 'Video play to ' + percent + '%',
      '影片播放至 ' + percent + '%', '影片播放到 ' + percent + '%', '视频播放至 ' + percent + '%',
    ]),
  ];
  const fieldKey = value => value.normalize('NFKC').toLowerCase().replace(/[\s.]/g, '');
  const campaignStates = {
    enabled: /^(?:Enabled|啟用|已啟用)$/i,
    paused: /^(?:Paused|暫停|已暫停)$/i,
    removed: /^(?:Removed|移除|已移除)$/i,
  };

  function reportOptions(request) {
    const map = request.metricsByReport ?? {};
    if (!map || typeof map !== 'object' || Array.isArray(map) ||
        Object.entries(map).some(([id, names]) => !reports.includes(id) ||
          !Array.isArray(names) || names.some(name => typeof name !== 'string' || !name.trim()))) {
      throw new Error('指标清单须按报表标识提供非空列名');
    }
    const filters = request.campaignFilters ?? {};
    if (!filters || typeof filters !== 'object' || Array.isArray(filters) ||
        Object.keys(filters).some(key => key !== 'states' && key !== 'name')) {
      throw new Error('广告系列筛选只接受 states 和 name');
    }
    const states = filters.states ?? [];
    if (!Array.isArray(states) || states.some(state => !Object.hasOwn(campaignStates,state))) {
      throw new Error('广告系列状态须为 enabled、paused 或 removed');
    }
    const filterName = filters.name;
    if (filterName !== undefined && (!['contains','equals'].includes(filterName?.match) ||
        typeof filterName.value !== 'string' || !filterName.value.trim())) {
      throw new Error('广告系列名称需提供 contains 或 equals 以及非空名称');
    }
    const columns = Object.fromEntries(reports.map(id => {
      const extra = (map[id] ?? []).map(name => metricAliases.find(aliases =>
        aliases.some(alias => fieldKey(alias) === fieldKey(name.trim()))) ?? [name.trim()]);
      const unique = new Map([...metricAliases,...extra].map(aliases => [fieldKey(aliases[0]),aliases]));
      return [id,[...unique.values()]];
    }));
    return {
      columns, states:[...new Set(states)].sort(),
      name:filterName && {match:filterName.match,value:filterName.value.trim()},
    };
  }

  function create(tab, request) {
    const options = reportOptions(request);
    const selection = JSON.stringify(options);
    const customerId = request.customerId;
    if (!/^\d{3}-\d{3}-\d{4}$/.test(customerId)) throw new Error('缺少明确的 Customer ID');
    const start = localDate(request.start);
    const end = localDate(request.end);
    if (start > end) throw new Error('开始日期晚于结束日期');
    const granularity = request.granularity ?? 'range';
    if (!['range','month','day'].includes(granularity)) throw new Error('日期粒度须为 range、month 或 day');
    const daily = granularity === 'day';
    const recoverDownload = request.recoverDownload;
    if (recoverDownload !== undefined && typeof recoverDownload !== 'function') {
      throw new Error('恢复下载需要传入文件校验函数');
    }
    const p = tab.playwright;
    const role = (kind,name) => p.getByRole(kind,{name,exact:typeof name==='string'});
    const picker = role('button',/^(?:\d{4}年.*(?:選取日期範圍|不適用)|(?:[A-Za-z]+\.? \d{1,2}|\d{1,2} ).*(?:Select a date range|Not applicable))/);
    const completed = new Map();
    const pending = new Map();
    const timeZone = request.accountTimezone;
    const lastMonth = timeZone ? previousMonth(timeZone).join('/') : null;
    const localToday = timeZone ? new Intl.DateTimeFormat('sv-SE',{
      timeZone,year:'numeric',month:'2-digit',day:'2-digit',
    }).format(new Date()) : null;
    const yesterday = localToday ? shiftDate(localToday,-1) : null;
    let tabAccountContext;
    let language;
    let locale;
    let openedEditor = false;
    let appliedCampaignReport;
    let campaignNames;
    let completeCampaignScope = false;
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
      const found = accountFrom(await p.domSnapshot()) || (ids.length === 1 ? ids[0] : null);
      if (found !== customerId) throw new Error('账户核对失败。预期 ' + customerId + '，页面显示 ' + (found || '未确认'));
      if (!tabAccountContext) tabAccountContext = url;
      locale = header.lang;
      if (/^en(?:-|$)/i.test(locale)) language = 'en';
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

    async function ensureDate(first, last) {
      const expected = first + '/' + last;
      const label = await picker.getAttribute('aria-label',clickOptions);
      if (displayedDates(label || '').join('/') === expected) return;

      const en = language === 'en';
      const presetName = expected === lastMonth ? (en ? 'Last month' : '上個月')
        : first === yesterday && last === yesterday ? (en ? 'Yesterday' : '昨天') : null;
      const openPicker = async () => {
        if ((await picker.getAttribute('aria-expanded',clickOptions)) !== 'true') await picker.press('Enter',clickOptions);
      };
      const changed = picker.and(role('button',new RegExp('^(?!' +
        (label || '').replace(/[.*+?^$()|[\]{}\\]/g,'\\$&') + '$)')));
      const applied = async () => {
        await changed.waitFor({state:'visible', ...clickOptions}).catch(() => {});
        return displayedDates(await picker.getAttribute('aria-label',clickOptions) || '').join('/') === expected;
      };

      await openPicker();
      if (presetName) {
        const editor = role('option',presetName);
        const list = role('menuitemradio',presetName);
        await editor.or(list).waitFor({state:'visible', ...clickOptions});
        if (await editor.isVisible()) {
          // 编辑器的日期面板可能与通知栏重叠，直接用键盘激活预设。
          await editor.press('Enter',clickOptions);
        } else {
          const label = list.getByText(presetName,{exact:true});
          await waitForStableLabel(label);
          await label.click(clickOptions);
        }
        if (await applied()) return;
        await openPicker();
      }

      const begin = role('textbox',en ? /^Start date/i : /^開始日期/);
      const finish = role('textbox',en ? /^End date/i : /^結束日期/);
      const apply = role('button',en ? 'Apply' : '套用');
      const enter = async (field, value) => {
        const [year,month,day] = value.split('-');
        const dayFirst = /^en-(?:gb|au|nz|ie)/i.test(locale);
        const text = (!en ? [year,month,day] : dayFirst ? [day,month,year] : [month,day,year]).join('/');
        // 按键录入会触发日期控件自身的解析，直接填充值可能在失去焦点时被还原。
        await field.press('ControlOrMeta+a',clickOptions);
        await field.pressSequentially(text,clickOptions);
        await field.press('Tab',clickOptions);
      };
      await begin.waitFor({state:'visible', ...clickOptions});
      const [, previousEnd] = displayedDates(label || '');
      if (previousEnd && first > previousEnd) await enter(finish,last);
      await enter(begin,first);
      await enter(finish,last);
      await apply.click(clickOptions);
      if (!(await applied())) throw new Error('页面未显示指定日期，请在当前报表应用 ' + first + ' 至 ' + last + ' 后继续');
    }

    async function waitForStableLabel(label) {
      await label.waitFor({state:'visible', ...clickOptions});
      const deadline = Date.now() + clickOptions.timeout;
      let previous;
      while (Date.now() < deadline) {
        const rect = await label.evaluate(element => {
          const box = element.getBoundingClientRect();
          const point = document.elementFromPoint(box.left + box.width / 2,box.top + box.height / 2);
          return box.width >= 5 && box.height >= 8 && element.contains(point)
            ? [box.left,box.top,box.width,box.height].map(Math.round).join('/') : null;
        });
        if (rect && rect === previous) return;
        previous = rect;
      }
      throw new Error('菜单文字仍在移动或被遮挡');
    }

    async function ensureDaySegment(id, useDay) {
      const en = language === 'en';
      const day = en ? 'Day' : '天';
      if (Object.hasOwn(templates,id)) {
        const header = role('columnheader',day).or(role('columnheader',en ? 'Date' : '日期'));
        const active = await header.isVisible();
        if (active && useDay) return true;
        const selected = role('list').getByRole('button',{name:day,exact:true});
        if (active || await selected.isVisible()) {
          // 发现已有日期列或日期被放在列轴，重新打开本次任务的临时模板。
          await openReport(id);
          await downloadControls(id).ready.waitFor({state:'visible', ...clickOptions});
          await verifyAccount();
          await selected.waitFor({state:'hidden', ...clickOptions});
        }
        if (!useDay) return true;
        const field = p.locator('chip-deck').getByRole('button',{name:day,exact:true});
        const search = role('textbox',en ? /^Search metrics and dimensions/i : /^搜尋指標和維度/);
        if (!(await field.isVisible()) && await search.isVisible()) await search.fill(day,clickOptions);
        try {
          await field.waitFor({state:'visible',timeout:2500});
        } catch {
          return false;
        }
        if (!(await field.isEnabled())) return false;
        await field.click(clickOptions);
        const rowName = en ? /^(?:Row|Rows)$/ : '列';
        const row = role('option',rowName);
        await row.waitFor({state:'visible', ...clickOptions});
        if (!(await row.isEnabled())) {
          await field.press('Escape',clickOptions).catch(() => {});
          return false;
        }
        // 菜单展开时鼠标坐标会移动，先用键盘选中并核对行轴选项。
        const menu = role('listbox').filter({has:row});
        const rowId = await row.getAttribute('id',clickOptions);
        let selectedId = await menu.getAttribute('aria-activedescendant',clickOptions);
        if (selectedId !== rowId) {
          await menu.press(selectedId ? 'ArrowUp' : 'ArrowDown',clickOptions);
          selectedId = await menu.getAttribute('aria-activedescendant',clickOptions);
        }
        if (!rowId || selectedId !== rowId) throw new Error('未能选中日期维度的行轴选项');
        await menu.press('Enter',clickOptions);
        await header.waitFor({state:'visible', ...clickOptions});
        return true;
      }

      const segment = downloadControls(id).ready.getByRole('button',{name:en ? /^Segment\b/i : /^區隔/});
      const activeDay = /按天區隔|segment(?:ed|ation)? by day/i;
      if (!(await segment.isVisible())) return !useDay;
      if (activeDay.test(await segment.getAttribute('aria-label',clickOptions) || '') === useDay) return true;
      // 列表菜单项本身不可聚焦，直接点击内部的可见文字。
      const item = label => role('menuitemradio',label).getByText(label,{exact:true});
      await segment.press('Enter',clickOptions);
      if (useDay) {
        const time = item(en ? 'Time' : '時間');
        if (!(await time.isVisible())) {
          await p.domSnapshot();
          if (!(await time.isVisible())) return false;
        }
        await waitForStableLabel(time);
        await time.click(clickOptions);
      }
      const option = item(useDay ? day : en ? 'None' : '無');
      try {
        await option.waitFor({state:'visible',timeout:2500});
      } catch (error) {
        if (useDay) return false;
        throw error;
      }
      const optionRole = role('menuitemradio',useDay ? day : en ? 'None' : '無');
      if (useDay && !(await optionRole.isEnabled())) return false;
      await waitForStableLabel(option);
      await option.click(clickOptions);
      const state = p.getByRole('button',{name:useDay ? activeDay : en ? /segmentation off|segment.*off/i : /區隔已關閉/});
      await state.waitFor({state:'visible', ...clickOptions});
      return true;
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
      appliedCampaignReport = undefined;
      const en = language === 'en';
      if (Object.hasOwn(templates,id)) {
        const url = new URL(await tab.url());
        const close = role('banner').getByRole('button',{name:en ? 'Close' : '關閉',exact:true});
        if (url.pathname === '/aw/reporteditor/view' && await close.isVisible()) {
          if (!openedEditor) {
            const unsaved = role('button',en ? /Unsaved/i : /未儲存/);
            if (await unsaved.isVisible()) throw new Error('当前标签页有未保存的报表，请另开一个报表编辑器标签页');
          }
          await close.click(clickOptions);
          const discard = role('dialog',en ? /leave this (?:page|site)/i : /確定要離開此頁/);
          const editorHome = role('heading',en ? /^Report editor$/i : '報表編輯器');
          await editorHome.or(discard).waitFor({state:'visible', ...clickOptions});
          if (await discard.isVisible()) {
            if (!openedEditor) throw new Error('当前标签页有未保存的报表，请另开一个报表编辑器标签页');
            await discard.getByRole('button',{name:en ? 'Leave' : '離開',exact:true}).click(clickOptions);
          }
        } else {
          await goKnownRoute('/aw/reporteditor');
        }
        const prefix = id === 'creative' ? 'Ads and assets' : 'Performance summary';
        const template = role('button',en ? new RegExp('^' + prefix + ' ' + english[id] + ' ') : templates[id]);
        if (en) {
          const plainTemplate = role('button',new RegExp('^' + english[id] + ' '));
          await template.or(plainTemplate).first().waitFor({state:'visible',...clickOptions});
          await ((await template.isVisible()) ? template : plainTemplate).click(clickOptions);
        } else {
          await template.click(clickOptions);
        }
        openedEditor = true;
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
      const fromBrowser = event?.then(async file => {
        if (controller.signal.aborted) throw new Error('已通过本地文件确认下载');
        const path = await file.path({timeout:20000});
        if (!path) throw new Error('浏览器未返回下载文件路径');
        return {path,extractedAt:new Date().toISOString(),source:'browser'};
      });
      if (!recoverDownload) return fromBrowser;
      const fromDisk = Promise.resolve().then(async () => {
        const entry = await recoverDownload({
          customerId,start:attempt.start ?? start,end:attempt.end ?? end,
          campaignFilters:request.campaignFilters,
          granularity:daily ? 'day' : 'range',reports:[attempt],
        },controller.signal);
        if (entry?.status !== 'downloaded' || entry.id !== attempt.id || !entry.path || !entry.extractedAt) {
          throw new Error(entry?.reason || '未找到唯一且通过校验的本地 CSV');
        }
        return {path:entry.path,extractedAt:entry.extractedAt,source:'disk'};
      });
      try {
        // 任一路确认文件即可继续，另一路失败不能提前中止下载。
        return await (fromBrowser ? Promise.any([fromBrowser,fromDisk]) : fromDisk);
      } catch (error) {
        if (!fromBrowser) throw error;
        throw new Error(error.errors.map(cause => String(cause.message || cause)).join('；'));
      } finally {
        controller.abort();
      }
    }

    const fieldPattern = aliases => new RegExp('^(?:' + aliases.map(name =>
      name.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s*')).join('|') + ')$','i');

    async function uniqueVisible(locators) {
      for (const locator of locators) {
        const candidates = await locator.all();
        const visible = [];
        for (const candidate of candidates) {
          if (await candidate.isVisible()) visible.push(candidate);
        }
        if (visible.length === 1) return visible[0];
        if (visible.length > 1) return null;
      }
      return null;
    }

    const filtersPanel = () => role('grid',/^(?:Filters Applied:?|已套用的篩選(?:器|條件)[:：]?)$/i);
    const stateField = /^(?:Campaign state|廣告活動狀態)$/i;
    const nameField = /^(?:Campaign name|廣告活動名稱)$/i;

    async function waitUnique(locators, timeout = 3000) {
      await locators.reduce((left,right) => left.or(right)).first()
        .waitFor({state:'visible',timeout}).catch(() => {});
      return uniqueVisible(locators);
    }

    async function openFilter(download, field, existing) {
      const panel = filtersPanel();
      const label = language === 'en' ? field.source.includes('Campaign state') ? 'Campaign state' : 'Campaign name'
        : field.source.includes('Campaign state') ? '廣告活動狀態' : '廣告活動名稱';
      if (existing) {
        await existing.click(clickOptions);
      } else {
        if (!(await panel.first().isVisible())) {
          const trigger = await uniqueVisible([
            download.ready.getByRole('button',{name:/^(?:Add filter|Filter|新增篩選(?:器|條件)|篩選)$/i}),
            role('button',/^(?:Filter(?: Bar .*)?|篩選(?:器|列.*)?)$/i),
          ]);
          if (!trigger) throw new Error('当前报表未找到广告系列筛选入口');
          await trigger.click(clickOptions);
        }
        const add = await waitUnique([panel.getByRole('combobox',{
          name:/^(?:Add(?: filter)?|新增(?:篩選器|篩選條件)?)$/i,
        })]);
        if (!add) throw new Error('当前报表未找到添加筛选控件');
        await add.fill(label,clickOptions);
        const choice = await waitUnique([role('menuitem',field),role('option',field)]);
        if (!choice) throw new Error('当前报表未找到筛选字段 ' + label);
        await choice.click(clickOptions);
      }
      const title = new RegExp('^(?:' + label + ')(?:$|\\s|[:：])','i');
      const dialog = await waitUnique([role('dialog',title)]);
      if (!dialog) throw new Error('筛选表单未打开：' + label);
      return dialog;
    }

    async function setCampaignFilter(download, criteria) {
      const states = criteria.states;
      const field = states ? stateField : nameField;
      const appliedLabel = states ? /^(?:Campaign state|廣告活動狀態)(?:\s|[:：]).+/i
        : /^(?:Campaign name|廣告活動名稱)(?:\s|[:：]).+/i;
      const existing = await uniqueVisible([filtersPanel().getByRole('button',{name:appliedLabel})]);
      const dialog = await openFilter(download,field,existing);
      const values = criteria.values;
      const inputName = /^(?:Enter one value per line|Value|每行輸入一個值|值|輸入值)$/i;
      if (states) {
        for (const [state,label] of Object.entries(campaignStates)) {
          const checkbox = await uniqueVisible([dialog.getByRole('checkbox',{name:label})]);
          if (!checkbox) throw new Error('当前报表缺少状态选项 ' + state);
          const checked = await checkbox.getAttribute('aria-checked',clickOptions) === 'true' ||
            await checkbox.evaluate(element => Boolean(element.checked));
          if (checked !== states.includes(state)) await checkbox.click(clickOptions);
        }
      } else {
        const operator = await uniqueVisible([dialog.getByRole('button',{
          name:/^(?:Select operator|選取運算子|選擇運算子|選取運算符號|選取運算式|選取運算符)/i,
        })]);
        if (!operator) throw new Error('当前报表未找到名称匹配方式');
        await operator.click(clickOptions);
        const kind = criteria.match === 'equals' ? /^(?:is|equals|等於|是|完全相符)$/i : /^(?:contains|包含)$/i;
        const option = await waitUnique([role('option',kind)]);
        if (!option) throw new Error('当前报表不支持指定的名称匹配方式');
        await option.click(clickOptions);
        const input = await uniqueVisible([dialog.getByRole('textbox',{name:inputName})]);
        if (!input) throw new Error('当前报表未找到广告系列名称输入框');
        await input.fill(values.join('\n'),clickOptions);
      }
      await dialog.getByRole('button',{name:/^(?:Apply|套用)$/i}).click(clickOptions);

      // 大量名称时筛选摘要可能缩写，重新打开表单核对全部值。
      const applied = await waitUnique([filtersPanel().getByRole('button',{name:appliedLabel})]);
      if (!applied) throw new Error('页面未显示已套用的广告系列筛选');
      const saved = await openFilter(download,field,applied);
      try {
        if (states) {
          for (const [state,label] of Object.entries(campaignStates)) {
            const checkbox = saved.getByRole('checkbox',{name:label});
            const checked = await checkbox.getAttribute('aria-checked',clickOptions) === 'true' ||
              await checkbox.evaluate(element => Boolean(element.checked));
            if (checked !== states.includes(state)) throw new Error('已套用的广告系列状态不匹配');
          }
        } else {
          const actual = await saved.getByRole('textbox',{name:inputName}).evaluate(element => element.value);
          const operator = await saved.getByRole('button',{
            name:criteria.match === 'equals' ? /(?:\bis\b|\bequals\b|等於|完全相符|(?:\s|^)是$)$/i : /(?:\bcontains\b|包含)$/i,
          }).count();
          if (operator !== 1 || actual.split(/\r?\n/).sort().join('\n') !== [...values].sort().join('\n')) {
            throw new Error('已套用的名称条件与请求不匹配');
          }
        }
      } finally {
        await saved.getByRole('button',{name:/^(?:Close|關閉)$/i}).click(clickOptions);
      }
    }

    async function includeAllCampaignStates() {
      const scope = role('banner').getByRole('button',{
        name:/^(?:All campaigns|所有廣告活動|全部廣告活動)(?:\s|$)/i,
      });
      if (!(await scope.isVisible())) throw new Error('无法确认所有广告系列的账户范围');
      await scope.click(clickOptions);
      const status = await waitUnique([filtersPanel().getByRole('button',{
        name:/^(?:Campaign status|廣告活動狀態)\s*[:：]/i,
      })]);
      if (!status) {
        await scope.press('Escape',clickOptions);
        throw new Error('无法核对广告系列选择器的状态限制');
      }
      const allStatus = filtersPanel().getByRole('button',{
        name:/^(?:Campaign status|廣告活動狀態)\s*[:：]\s*(?:All|全部|所有)$/i,
      });
      if (await allStatus.isVisible()) {
        await scope.press('Escape',clickOptions);
        return;
      }
      await status.click(clickOptions);
      const all = await waitUnique([role('option',/^(?:All|全部|所有)$/i)]);
      if (!all) throw new Error('当前账户范围不支持纳入所有广告系列状态');
      await all.press('Enter',clickOptions);
      await allStatus.waitFor({state:'visible', ...clickOptions});
      const apply = role('button',/^(?:Apply view|套用檢視(?:表)?)$/i);
      await apply.press('Enter',clickOptions);
      await apply.waitFor({state:'hidden', ...clickOptions});
      await verifyAccount();
    }

    async function campaignSelection() {
      await openReport('campaign');
      const download = downloadControls('campaign');
      await download.ready.waitFor({state:'visible', ...clickOptions});
      await verifyAccount();
      await ensureDate(start,end);
      await setCampaignFilter(download,{states:options.states});
      if (options.name) {
        await setCampaignFilter(download,{match:options.name.match,values:[options.name.value]});
      }
      const name = language === 'en' ? 'Campaign' : '廣告活動';
      const grid = p.getByRole('grid').filter({has:role('columnheader',name)});
      const names = new Set();
      const next = role('button',/^(?:Go to the next page|前往下一頁|下一頁)$/i);
      const counter = p.getByText(/^\s*[\d,]+\s*[-–]\s*[\d,]+\s*(?:of|共|\/)\s*[\d,]+\s*$/i);
      const pageSize = await uniqueVisible([role('button',/^(?:Show rows:|顯示列數[:：])/i)]);
      if (pageSize && !(await pageSize.getAttribute('aria-label',clickOptions) || '').includes('10 ')) {
        await pageSize.press('Enter',clickOptions);
        const ten = await waitUnique([role('option','10'),role('menuitemradio','10')],1000);
        if (ten) await ten.press('Enter',clickOptions);
        else await pageSize.press('Escape',clickOptions);
      }
      const pageRange = async () => {
        if (!(await counter.isVisible())) throw new Error('未能核对广告系列清单的分页数量');
        return (await counter.innerText(clickOptions)).replace(/,/g,'').match(/\d+/g).map(Number);
      };
      if (await p.getByText(/^(?:No (?:results|data)(?: to display)?|沒有(?:結果|資料))$/i).first().isVisible()) return [];
      let previousEnd = 0;
      let total;
      while (true) {
        const [first,last,count] = await pageRange();
        if (count === 0) return [];
        if (total !== undefined && count !== total || first !== previousEnd + 1 || last < first || last > count) {
          throw new Error('广告系列清单分页发生变化');
        }
        total = count;
        const rows = await grid.evaluate((element,names) => {
          const headers = Array.from(element.querySelectorAll('[role=columnheader],th'));
          const index = headers.findIndex(header =>
            (header.getAttribute('aria-label') || header.innerText.split('\n')[0]).trim() === names);
          if (index < 0) return null;
          return Array.from(element.querySelectorAll('[role=row],tr'))
            .map(row => row.querySelectorAll('[role=gridcell],td')[index]?.textContent.trim())
            .filter(value => value && !/^(?:Total|總計)(?:$|[:：])/.test(value));
        },name);
        if (!rows || rows.length !== last-first+1) throw new Error('当前只显示部分广告系列，无法安全生成状态筛选');
        rows.forEach(value => names.add(value));
        if (last === total) break;
        previousEnd = last;
        await next.click(clickOptions);
        const nextStart = String(last+1).split('').join(',?');
        await p.getByText(new RegExp('^\\s*' + nextStart + '\\s*[-–]\\s*[^\\n]+$')).first()
          .waitFor({state:'visible',timeout:3000});
      }
      if (names.size !== total) throw new Error('广告系列名称不唯一，无法将状态条件转换为名称条件');
      return [...names];
    }

    async function applyCampaignFilters(id, download) {
      if (!options.states.length && !options.name) return;
      if (appliedCampaignReport === id) return;
      if (Object.hasOwn(templates,id)) {
        if (options.states.length) await setCampaignFilter(download,{states:options.states});
        if (options.name) await setCampaignFilter(download,{match:options.name.match,values:[options.name.value]});
      } else if (options.states.length) {
        if (!campaignNames?.length) throw new Error('没有符合条件的广告系列');
        await setCampaignFilter(download,{match:'equals',values:campaignNames});
      } else {
        await setCampaignFilter(download,{match:options.name.match,values:[options.name.value]});
      }
      appliedCampaignReport = id;
    }

    async function selectMetrics(id, download) {
      const requested = options.columns[id];
      const editor = Object.hasOwn(templates,id);
      const manage = /^(?:Columns|欄|欄位)$/i;
      let open;
      try {
        const absent = [];
        for (const aliases of requested) {
          if (!(await role('columnheader',fieldPattern(aliases)).first().isVisible())) absent.push(aliases);
        }
        if (!absent.length) return {requestedColumns:requested};
        if (!editor) {
          open = await uniqueVisible([download.ready.getByRole('button',{name:manage})]);
          if (!open) return {requestedColumns:requested};
          await open.click(clickOptions);
          const modify = await uniqueVisible([role('menuitem',/^(?:Modify columns|修改欄位?)$/i)]);
          if (modify) await modify.click(clickOptions);
          await role('heading',/^(?:Modify columns|修改欄位?)/i).waitFor({state:'visible',timeout:3000});
        }
        for (const aliases of absent) {
          const label = fieldPattern(aliases);
          // 英文站点搜索原始英文简称，繁中站点优先尝试对应的繁中列名。
          const localized = aliases.filter(name => /[\u3400-\u9fff]/.test(name) === (language !== 'en'));
          const queries = [...new Set([...localized,...aliases])];
          if (editor) {
            const search = role('textbox',/^(?:Search metrics and dimensions|搜尋指標和維度)$/i);
            for (const name of queries) {
              await search.fill(name,clickOptions);
              const result = await waitUnique([
                p.locator('chip-deck').getByRole('button',{name:label}),
                p.getByRole('button').filter({has:p.getByText(label,{exact:true})}),
              ],450);
              if (!result || !(await result.isEnabled())) continue;
              await result.click(clickOptions);
              const column = await uniqueVisible([role('option',/^(?:Column|Columns|欄|欄位)$/i)]);
              if (column && await column.isEnabled()) await column.click(clickOptions);
              else if (column) await result.press('Escape',clickOptions);
              break;
            }
          } else {
            const search = role('combobox',/^(?:Search|搜尋)$/i);
            if (!(await search.isVisible())) {
              const trigger = await uniqueVisible([role('button',/^(?:Search your columns|搜尋您的欄位|搜尋欄位)$/i)]);
              if (trigger) await trigger.click(clickOptions);
            }
            if (!(await search.isVisible())) continue;
            for (const name of queries) {
              await search.fill(name,clickOptions);
              const option = await waitUnique([role('option',label)],450);
              if (!option) continue;
              await option.click(clickOptions);
              break;
            }
          }
        }
        if (editor) {
          await role('textbox',/^(?:Search metrics and dimensions|搜尋指標和維度)$/i).fill('',clickOptions);
        } else {
          // 只应用当前表格的列，保留「保存列组合」的默认未选中状态。
          await role('button',/^(?:Apply|套用)$/i).click(clickOptions);
        }
      } catch (error) {
        if (open) {
          const close = await uniqueVisible([role('button',/^(?:Cancel|取消)$/i)]).catch(() => null);
          if (close) await close.click(clickOptions).catch(() => {});
          else await open.press('Escape',clickOptions).catch(() => {});
        }
        console.log('选列未完成，将以实际 CSV 表头为准：' + String(error.message || error).split('\n')[0]);
      }
      return {requestedColumns:requested};
    }

    async function runPart(part) {
      const {id} = part;
      const key = reportKey(part);
      const first = part.start ?? start;
      const last = part.end ?? end;
      let step = '核对输入和账户';
      try {
        if (!reports.includes(id)) throw new Error('不支持的报表：' + id);
        if (completed.has(key)) return completed.get(key);
        if (pending.has(key)) return pending.get(key);
        if (!tabAccountContext) await verifyAccount();
        else await verifyUrl();
        step = '核对广告系列状态范围';
        if (options.states.length && !completeCampaignScope) {
          await includeAllCampaignStates();
          completeCampaignScope = true;
        }
        if (options.states.length && !Object.hasOwn(templates,id) && campaignNames === undefined) {
          campaignNames = await campaignSelection();
        }
        step = '打开报表';
        const download = downloadControls(id);
        const onEditorView = new URL(await tab.url()).pathname === '/aw/reporteditor/view';
        if ((Object.hasOwn(templates,id) && !onEditorView) || !(await download.ready.isVisible())) {
          await openReport(id);
        }
        await download.ready.waitFor({state:'visible',timeout:8000});
        await verifyAccount();
        if (options.states.includes('removed') && !Object.hasOwn(templates,id) && appliedCampaignReport !== id) {
          step = '核对列表的广告系列状态范围';
          await includeAllCampaignStates();
        }
        const en = language === 'en';
        const intros = role('dialog', en ? /^Report generator(?: updates)?$/i : /^報表產生器/);
        for (const intro of await intros.all()) {
          const dismiss = intro.getByRole('button',{name:en ? 'Dismiss' : /^(?:關閉|略過)$/,exact:true});
          if (await dismiss.isVisible()) await dismiss.click(clickOptions);
        }
        // 已有日拆分的列表切到整月前，先清除拆分，避免界面日期跨度限制。
        step = '设置日期粒度';
        if (!part.daySegment) await ensureDaySegment(id,false);
        step = '设置和核对日期';
        await ensureDate(first,last);
        step = '设置日期粒度';
        if (part.daySegment && !(await ensureDaySegment(id,true))) {
          // 关闭仍展开的分段菜单，避免阻挡逐日回退时的日期选择器。
          const segment = download.ready.getByRole('button',{name:en ? /^Segment/i : /^區隔/});
          if (!Object.hasOwn(templates,id) && await segment.isVisible() &&
              await segment.getAttribute('aria-expanded',clickOptions) === 'true') {
            await segment.press('Enter',clickOptions);
          }
          const result = {...part,selection,status:'unsupported',step,reason:'当前报表无法应用天维度，改为逐日导出'};
          completed.set(key,result);
          return result;
        }
        if (part.daySegment) {
          step = '设置和核对日期';
          await ensureDate(first,last);
        }
        step = '应用广告系列筛选';
        await applyCampaignFilters(id,download);
        step = '配置导出指标';
        const exportDetails = {selection,...await selectMetrics(id,download)};
        step = '打开 CSV 下载菜单';
        const dialog = role('dialog',en ? 'Download' : '下載');
        const choice = download.option.or(dialog);
        const isEditor = Object.hasOwn(templates,id);
        if (!(await choice.isVisible())) {
          if (isEditor) await download.button.click(clickOptions);
          else await download.button.press('Enter',clickOptions);
        }
        await choice.waitFor({state:'visible', ...clickOptions});
        const hasDialog = await dialog.isVisible();
        const nativeLabel = isEditor ? null : download.option.getByText('.csv',{exact:true});
        if (!hasDialog) {
          if (!(await download.option.isEnabled())) throw new Error('CSV 选项不可用');
          // 列表视图的菜单项不可聚焦，定位其内部标签并确认鼠标能命中它。
          if (nativeLabel) await waitForStableLabel(nativeLabel);
        }
        const sheetsDialog = role('dialog',en ? /^Download to Google Sheets$/i : '下載到 Google 試算表');
        const event = p.waitForEvent?.('download',{timeout:recoverDownload ? 15000 : 50000});
        event?.catch(() => {});
        step = '下载 CSV';
        const requestedAt = new Date().toISOString();
        const attempt = {...part,...exportDetails,status:'download_pending',requestedAt,language};
        if (!hasDialog) {
          pending.set(key,attempt);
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
          pending.set(key,attempt);
          await dialog.getByRole('button',{name:en ? 'Download' : '下載',exact:true}).click(clickOptions);
        }
        step = '取得本地下载文件';
        const file = await awaitDownload(event,attempt);
        const result = {...file,...part,...exportDetails,status:'downloaded',language};
        pending.delete(key);
        completed.set(key,result);
        return result;
      } catch (error) {
        if (pending.has(key)) {
          const result = {...pending.get(key),step,reason:String(error.message || error).split('\n')[0]};
          pending.set(key,result);
          return result;
        }
        return {...part,selection,status:'unavailable',step,reason:String(error.message || error).split('\n')[0]};
      }
    }

    async function runBatch(ids = reports, {resume = [], force = false, limit = Infinity, onResult} = {}) {
      if (running) throw new Error('此标签页已有导出任务');
      if (!Array.isArray(ids) || !(limit === Infinity || Number.isInteger(limit) && limit >= 1) ||
          ids.some(id => !reports.includes(id)) || new Set(ids).size !== ids.length) {
        throw new Error('报表清单或本批上限无效');
      }
      running = true;
      const startedAt = Date.now();
      const results = [];
      try {
        await verifyAccount();
        const eligible = resume.filter(entry => entry.selection === selection && ids.includes(entry.id) &&
          (daily ? entry.start >= start && entry.end <= end : !entry.start));
        const reusable = new Map(eligible.map(entry => [reportKey(entry),entry]));
        for (const entry of eligible.filter(item => item.status === 'download_pending')) {
          const key = reportKey(entry);
          if (!pending.has(key) && !completed.has(key)) pending.set(key,entry);
        }
        const queue = reports.filter(id => ids.includes(id)).flatMap(id => {
          if (!daily) return [{id}];
          // Google Ads 的列表视图最多按天区隔 16 天。报表编辑器使用天维度，优先尝试整段。
          const windows = Object.hasOwn(templates,id) ? [[start,end]] : dateWindows(start,end,16);
          return windows
            .map(([first,last]) => ({id,start:first,end:last,daySegment:first !== last}));
        });
        let attempts = 0;
        for (let index = 0; index < queue.length; index += 1) {
          const part = queue[index];
          const key = reportKey(part);
          const prior = reusable.get(key);
          const cached = completed.get(key);
          const unsupported = [cached,prior].find(entry => part.daySegment && entry?.status === 'unsupported');
          const saved = unsupported || (!force && (cached || (prior?.status === 'downloaded' && prior)));
          if (!saved && attempts >= limit) return {language,granularity,elapsedMs:Date.now() - startedAt,reports:results,more:true};
          if (force) completed.delete(key);
          if (!saved) attempts += 1;
          const reportStartedAt = Date.now();
          const result = saved || {...await runPart(part), elapsedMs:Date.now() - reportStartedAt};
          results.push(result);
          if (onResult) await onResult(result);
          if (result.status === 'unsupported' && part.daySegment) {
            const perDay = dateWindows(part.start,part.end,1)
              .map(([day]) => ({id:part.id,start:day,end:day,daySegment:false}));
            queue.splice(index + 1,0,...perDay);
          }
          if (result.status === 'download_pending' || /核对日期|账户/.test(result.step || '')) {
            return {language,granularity,elapsedMs:Date.now() - startedAt,reports:results,more:true};
          }
        }
        return {language,granularity,elapsedMs:Date.now() - startedAt,reports:results,more:false};
      } finally {
        running = false;
      }
    }

    async function runOne(id) {
      if (!daily) return runPart({id});
      return runBatch([id]);
    }

    function resolvePending(idOrPart, recovered) {
      const keys = typeof idOrPart === 'string'
        ? [...pending].filter(([,entry]) => entry.id === idOrPart).map(([key]) => key)
        : [reportKey(idOrPart)];
      const [key] = keys;
      if (running || keys.length !== 1 || !pending.has(key)) throw new Error('无法唯一定位待确认下载');
      const part = pending.get(key);
      if (recovered && (recovered.id !== part.id || recovered.status !== 'downloaded' || !recovered.path ||
          (part.start && reportKey(recovered) !== key))) {
        throw new Error('恢复记录无效');
      }
      if (recovered) completed.set(key,recovered);
      pending.delete(key);
    }

    return Object.freeze({verifyAccount,runOne,runBatch,resolvePending,selection});
  }

  async function runParallel(workers, ids = reports, {onResult, ...options} = {}) {
    if (!Array.isArray(workers) || workers.length < 1 || workers.length > 2 ||
        new Set(workers).size !== workers.length) {
      throw new Error('需要一到两个独立的报表会话');
    }
    if (!Array.isArray(ids) || ids.some(id => !reports.includes(id)) ||
        new Set(ids).size !== ids.length) {
      throw new Error('报表清单无效');
    }

    const [primary, secondary] = workers;
    await primary.verifyAccount();
    let fallbackReason;
    if (secondary) {
      try {
        await secondary.verifyAccount();
      } catch (error) {
        fallbackReason = String(error?.message || error).split('\n')[0] || '第二个标签页无法核验账户';
      }
    }

    // Keep the editor and the list views in separate tabs.
    const assignments = secondary && !fallbackReason
      ? [ids.filter(id => Object.hasOwn(templates, id)), ids.filter(id => Object.hasOwn(native, id))]
      : [ids];
    const results = await Promise.allSettled(assignments.map((assigned, index) => {
      if (assigned.length === 0) return {reports: [], more: false};
      return workers[index].runBatch(assigned, {
        ...options,
        onResult: onResult && (item => onResult(item, index)),
      });
    }));
    return {
      fallbackReason,
      groups: results.map((result, index) => ({...result, ids: assignments[index]})),
    };
  }

  return Object.freeze({create,runParallel,reports,displayedDates,accountFrom,reportKey,reportOptions});
})();

export default googleAdsExport;
