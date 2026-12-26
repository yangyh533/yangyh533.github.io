/* ==========================================================================
   查询页逻辑：参数表单 → 匹配条目 → 计数/筛选/分组 → 卡片 → 打印/导出
   页面里没有任何硬编码的试验内容，全部来自 data/options.js 与 data/tests.js。
   所有数据都用 textContent 写入 DOM，不拼 HTML 字符串（数据按纯文本渲染）。
   ========================================================================== */
(function (global) {
  'use strict';

  var APP = global.APP;
  var doc = global.document;

  var els = {};
  var state = {
    deviceId: '',
    voltage: '',
    conditions: {},
    filter: 'all',      // all | handover | preventive
    group: 'type',      // type | subsystem
    all: [],            // 当前参数下的全部命中条目（已排序、已去重）
    open: {},           // 已展开条文摘要的条目 id
    timer: null,
    condDefs: []
  };

  /* 报告表（打印 / 导出报告表）相关说明：
     表头字段、主体表格栏目、结论与签署栏、设备→报告表对应关系都在 data/report.js（APP_DATA_REPORT），
     本文件只负责按该定义渲染与导出，不在代码里硬编码任何报告栏目。 */

  var TYPE_LABEL = { handover: '交接试验', preventive: '预防性试验' };
  var TYPE_STD = { handover: 'GB 50150-2016', preventive: 'DL/T 596-2021' };
  var FILTER_LABEL = { all: '全部', handover: '仅交接试验', preventive: '仅预防性试验' };
  var GROUP_LABEL = { type: '按试验类别', subsystem: '按设备子系统' };
  var SECTION_LABEL = '通用/其他';

  /* ── 启动 ─────────────────────────────────────────────────────────────── */
  function init() {
    cacheEls();
    if (!els.device) { return; }

    if (!APP.dataReady()) {
      disableForm();
      renderLoadError();
      return;
    }

    buildDeviceOptions();
    bindEvents();
    renderInitial();
    syncPrintStamp();
  }

  function cacheEls() {
    els.device = doc.getElementById('device-select');
    els.voltageField = doc.getElementById('voltage-field');
    els.voltageSelect = doc.getElementById('voltage-select');
    els.voltageHint = doc.getElementById('voltage-hint');
    els.condFields = doc.getElementById('cond-fields');
    els.missingHint = doc.getElementById('missing-hint');
    els.resetBtn = doc.getElementById('reset-btn');
    els.formCard = doc.getElementById('form-card');

    els.count = doc.getElementById('results-count');
    els.body = doc.getElementById('results-body');
    els.printBtn = doc.getElementById('print-btn');
    els.exportBtn = doc.getElementById('export-btn');
    els.editBtn = doc.getElementById('edit-btn');
    els.toast = doc.getElementById('toast');

    els.printHead = doc.getElementById('print-head');
    els.printCond = doc.getElementById('print-cond');
    els.printMeta = doc.getElementById('print-meta');
    els.printFlag = doc.getElementById('print-flag');
    els.printFoot = doc.getElementById('print-foot');

    els.reportFields = doc.getElementById('report-fields');
    els.reportHead = doc.getElementById('report-head');
    els.reportTable = doc.getElementById('report-table');
    els.reportConclusion = doc.getElementById('report-conclusion');
    els.reportSign = doc.getElementById('report-sign');
    els.reportAttach = doc.getElementById('report-attach');
    els.reportAttachTitle = doc.getElementById('report-attach-title');
    els.exportReportBtn = doc.getElementById('export-report-btn');
  }

  function disableForm() {
    var selects = doc.querySelectorAll('#query-form select');
    for (var i = 0; i < selects.length; i++) { selects[i].disabled = true; }
    if (els.printBtn) { els.printBtn.disabled = true; }
    if (els.exportBtn) { els.exportBtn.disabled = true; }
    if (els.exportReportBtn) { els.exportReportBtn.disabled = true; }
  }

  /* ── 表单构建 ─────────────────────────────────────────────────────────── */
  function makeOption(value, label, disabled) {
    var opt = doc.createElement('option');
    opt.value = value;
    opt.textContent = label;
    if (disabled) { opt.disabled = true; }
    return opt;
  }

  function buildDeviceOptions() {
    var o = APP.options();
    APP.clear(els.device);
    var ph = makeOption('', '请选择设备类型', true);
    ph.selected = true;
    els.device.appendChild(ph);
    o.devices.forEach(function (d) {
      els.device.appendChild(makeOption(d.id, d.label, false));
    });
    els.device.value = '';
    els.voltageField.hidden = true;
    APP.clear(els.condFields);
  }

  function buildVoltageField(dev, prevVoltage) {
    els.voltageField.hidden = false;
    APP.clear(els.voltageSelect);
    els.voltageSelect.hidden = false;
    els.voltageField.classList.remove('field--missing');

    if (dev.voltage_agnostic) {
      var only = dev.voltages && dev.voltages[0];
      els.voltageSelect.appendChild(makeOption(only.value, only.label, false));
      els.voltageSelect.value = only.value;
      els.voltageSelect.disabled = true;
      els.voltageSelect.setAttribute('aria-required', 'false');
      state.voltage = only.value;
      setVoltageHint('该设备不区分电压等级', false);
      return;
    }

    els.voltageSelect.disabled = false;
    els.voltageSelect.setAttribute('aria-required', 'true');
    var ph = makeOption('', '请选择电压等级', true);
    ph.selected = true;
    els.voltageSelect.appendChild(ph);
    (dev.voltages || []).forEach(function (v) {
      els.voltageSelect.appendChild(makeOption(v.value, v.label, false));
    });
    els.voltageSelect.value = '';
    state.voltage = '';

    var list = (dev.voltages || []).map(function (v) { return v.value; });
    if (prevVoltage && list.indexOf(prevVoltage) === -1) {
      setVoltageHint('已切换设备，请重新选择电压等级', false);
    } else {
      setVoltageHint('', true);
    }
  }

  function setVoltageHint(text, hide) {
    els.voltageHint.textContent = text;
    els.voltageHint.hidden = !!hide;
  }

  function buildConditionFields(dev) {
    APP.clear(els.condFields);
    state.condDefs = dev.conditions || [];
    state.condDefs.forEach(function (c) {
      var field = APP.el('div', 'field');
      field.setAttribute('data-cond', c.id);

      var label = APP.el('label', 'field__label');
      label.setAttribute('for', 'cond-' + c.id);
      label.appendChild(doc.createTextNode(c.label));
      if (c.required) {
        var req = APP.el('span', 'field__req', '*');
        req.setAttribute('aria-hidden', 'true');
        label.appendChild(req);
      }

      var select = doc.createElement('select');
      select.className = 'select';
      select.id = 'cond-' + c.id;
      select.name = c.id;
      select.setAttribute('data-cond-select', c.id);
      select.setAttribute('aria-required', c.required ? 'true' : 'false');
      var ph = makeOption('', '请选择' + c.label, true);
      ph.selected = true;
      select.appendChild(ph);
      (c.options || []).forEach(function (op) {
        select.appendChild(makeOption(op.value, op.label, false));
      });
      select.value = '';

      field.appendChild(label);
      field.appendChild(select);
      if (c.required) { field.classList.add('field--missing'); }
      els.condFields.appendChild(field);
    });
  }

  /* ── 事件 ─────────────────────────────────────────────────────────────── */
  function bindEvents() {
    els.device.addEventListener('change', onDeviceChange);
    els.voltageSelect.addEventListener('change', onVoltageChange);
    els.condFields.addEventListener('change', onConditionChange);

    if (els.resetBtn) { els.resetBtn.addEventListener('click', resetAll); }
    if (els.editBtn) { els.editBtn.addEventListener('click', focusDevice); }
    if (els.printBtn) { els.printBtn.addEventListener('click', doPrint); }
    if (els.exportBtn) { els.exportBtn.addEventListener('click', exportCsv); }
    if (els.exportReportBtn) { els.exportReportBtn.addEventListener('click', exportReportCsv); }
    if (els.reportFields) { els.reportFields.addEventListener('input', renderReport); }

    var filters = doc.querySelectorAll('input[name="filter"]');
    for (var i = 0; i < filters.length; i++) {
      filters[i].addEventListener('change', function (ev) {
        if (!ev.target.checked) { return; }
        state.filter = ev.target.value;
        renderResults();
        syncPrintStamp();
      });
    }

    var groups = doc.querySelectorAll('input[name="group"]');
    for (var j = 0; j < groups.length; j++) {
      groups[j].addEventListener('change', function (ev) {
        if (!ev.target.checked) { return; }
        state.group = ev.target.value;
        renderResults();
      });
    }

    global.addEventListener('beforeprint', syncPrintStamp);
  }

  function onDeviceChange() {
    var prevDevice = state.deviceId;
    var prevVoltage = state.voltage;
    var id = els.device.value;

    state.deviceId = id;
    state.voltage = '';
    state.conditions = {};
    state.open = {};
    state.all = [];

    var dev = APP.deviceById(id);
    if (!dev) {
      els.voltageField.hidden = true;
      APP.clear(els.condFields);
      state.condDefs = [];
      updateMissingHint();
      renderInitial();
      syncPrintStamp();
      return;
    }

    buildVoltageField(dev, prevDevice && prevDevice !== id ? prevVoltage : '');
    buildConditionFields(dev);
    updateMissingHint();

    if (isComplete()) { scheduleQuery(); } else { renderInitial(); syncPrintStamp(); }
  }

  function onVoltageChange() {
    state.voltage = els.voltageSelect.value;
    if (state.voltage) { setVoltageHint('', true); }
    updateMissingHint();
    afterInputChange();
  }

  function onConditionChange(ev) {
    var sel = ev.target;
    if (!sel || !sel.getAttribute) { return; }
    var id = sel.getAttribute('data-cond-select');
    if (!id) { return; }
    state.conditions[id] = sel.value;
    updateMissingHint();
    afterInputChange();
  }

  function afterInputChange() {
    if (isComplete()) { scheduleQuery(); } else { renderInitial(); syncPrintStamp(); }
  }

  /* ── 必填校验 ─────────────────────────────────────────────────────────── */
  function currentDevice() { return APP.deviceById(state.deviceId); }

  function isComplete() {
    var dev = currentDevice();
    if (!dev) { return false; }
    if (!dev.voltage_agnostic && !state.voltage) { return false; }
    var conds = dev.conditions || [];
    for (var i = 0; i < conds.length; i++) {
      if (conds[i].required && !state.conditions[conds[i].id]) { return false; }
    }
    return true;
  }

  function missingLabels() {
    var dev = currentDevice();
    if (!dev) { return []; }
    var missing = [];
    if (!dev.voltage_agnostic && !state.voltage) { missing.push('电压等级'); }
    (dev.conditions || []).forEach(function (c) {
      if (c.required && !state.conditions[c.id]) { missing.push(c.label); }
    });
    return missing;
  }

  function updateMissingHint() {
    var dev = currentDevice();
    var missing = missingLabels();

    if (els.voltageField) {
      els.voltageField.classList.toggle('field--missing', !!dev && !dev.voltage_agnostic && !state.voltage);
    }
    var fields = els.condFields.querySelectorAll('[data-cond]');
    for (var i = 0; i < fields.length; i++) {
      var id = fields[i].getAttribute('data-cond');
      fields[i].classList.toggle('field--missing', !state.conditions[id]);
    }

    if (!dev) {
      els.missingHint.textContent = '';
      els.missingHint.className = 'form-hint form-hint--none';
      return;
    }
    if (missing.length) {
      els.missingHint.textContent = '请先选择：' + missing.join('、');
      els.missingHint.className = 'form-hint';
    } else {
      els.missingHint.textContent = '参数已选齐，结果已在下方更新';
      els.missingHint.className = 'form-hint form-hint--ok';
    }
  }

  /* ── 查询 ─────────────────────────────────────────────────────────────── */
  function scheduleQuery() {
    if (state.timer) { global.clearTimeout(state.timer); }
    state.timer = global.setTimeout(function () {
      state.timer = null;
      runQuery();
    }, 60);
  }

  function matches(it) {
    if (it.device !== state.deviceId) { return false; }
    if ((it.voltages || []).indexOf(state.voltage) === -1) { return false; }
    var conds = it.conditions || {};
    for (var key in conds) {
      if (!Object.prototype.hasOwnProperty.call(conds, key)) { continue; }
      if ((conds[key] || []).indexOf(state.conditions[key]) === -1) { return false; }
    }
    return true;
  }

  function clauseNumbers(clause) {
    var parts = String(clause == null ? '' : clause).split(/[^0-9]+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] !== '') { out.push(parseInt(parts[i], 10)); }
    }
    return out;
  }

  function stdOrder(std) {
    if (std === 'GB 50150-2016') { return 0; }
    if (std === 'DL/T 596-2021') { return 1; }
    return 9;
  }

  function cmpItem(a, b) {
    var ta = a.type === 'preventive' ? 1 : 0;
    var tb = b.type === 'preventive' ? 1 : 0;
    if (ta !== tb) { return ta - tb; }
    if (a.sort_no !== b.sort_no) { return (a.sort_no || 0) - (b.sort_no || 0); }
    var s = stdOrder(a.standard) - stdOrder(b.standard);
    if (s) { return s; }
    var ca = clauseNumbers(a.clause), cb = clauseNumbers(b.clause);
    var n = Math.max(ca.length, cb.length);
    for (var i = 0; i < n; i++) {
      var x = ca[i] || 0, y = cb[i] || 0;
      if (x !== y) { return x - y; }
    }
    if (a.id === b.id) { return 0; }
    return a.id < b.id ? -1 : 1;
  }

  function matchItems() {
    var tests = APP.tests();
    var seen = {};
    var out = [];
    tests.items.forEach(function (it) {
      if (seen[it.id]) { return; }           // 去重：同一条目只出现一次
      if (!matches(it)) { return; }
      seen[it.id] = true;
      out.push(it);
    });
    out.sort(cmpItem);
    return out;
  }

  function runQuery() {
    state.all = matchItems();
    renderResults();
    syncPrintStamp();
  }

  function filterItems(items) {
    if (state.filter === 'all') { return items.slice(); }
    return items.filter(function (it) { return it.type === state.filter; });
  }

  function buildGroups(items) {
    var groups = [];
    if (!items.length) { return groups; }
    if (state.group === 'subsystem') {
      var index = {};
      items.forEach(function (it) {
        var key = it.subsystem || SECTION_LABEL;
        if (!index[key]) {
          index[key] = { key: key, title: key, mod: it.type === 'preventive' ? 'preventive' : 'handover', items: [] };
          groups.push(index[key]);
        }
        index[key].items.push(it);
      });
      return groups;
    }
    ['handover', 'preventive'].forEach(function (type) {
      var list = items.filter(function (it) { return it.type === type; });
      if (!list.length) { return; }
      groups.push({
        key: type,
        title: TYPE_LABEL[type] + '（' + TYPE_STD[type] + '）',
        mod: type,
        items: list
      });
    });
    return groups;
  }

  /* ── 渲染：计数 / 按钮 / 列表 ─────────────────────────────────────────── */
  function setCount(mainText, subText) {
    APP.clear(els.count);
    if (mainText) { els.count.appendChild(doc.createTextNode(mainText)); }
    if (subText) {
      els.count.appendChild(doc.createTextNode(' '));
      els.count.appendChild(APP.el('span', null, subText));
    }
  }

  function setActionsEnabled(enabled) {
    if (els.printBtn) { els.printBtn.disabled = !enabled; }
    if (els.exportBtn) { els.exportBtn.disabled = !enabled; }
    if (els.exportReportBtn) { els.exportReportBtn.disabled = !enabled; }
  }

  function renderInitial() {
    if (!els.body) { return; }
    setCount('', '');
    setActionsEnabled(false);
    APP.clear(els.body);
    var box = APP.el('div', 'state');
    box.appendChild(APP.el('p', 'state__title', '请选择设备类型与参数，结果将显示在这里'));
    box.appendChild(APP.el('p', 'state__text', '选齐「设备类型」「电压等级」与该设备对应的条件项后，结果会自动出现在这里。'));
    els.body.appendChild(box);
  }

  function renderLoadError() {
    if (!els.body) { return; }
    setCount('', '');
    setActionsEnabled(false);
    APP.clear(els.body);
    var box = APP.el('div', 'state state--error');
    box.appendChild(APP.el('p', 'state__title', '数据加载失败，请刷新重试'));
    box.appendChild(APP.el('p', 'state__text', '没有取到数据文件（data/options.js、data/tests.js），当前无法查询。'));
    var actions = APP.el('div', 'state__actions');
    var btn = APP.el('button', 'btn', '刷新页面');
    btn.type = 'button';
    btn.addEventListener('click', function () { global.location.reload(); });
    actions.appendChild(btn);
    box.appendChild(actions);
    els.body.appendChild(box);
  }

  function renderNoMatch() {
    var box = APP.el('div', 'state');
    box.appendChild(APP.el('p', 'state__title', '未找到符合『' + describeConditions() + '』的试验项目'));
    box.appendChild(APP.el('p', 'state__text', '可能是该组合超出本期数据覆盖范围，不代表标准中没有对应试验。'));

    var actions = APP.el('div', 'state__actions');
    actions.appendChild(makeStateButton('修改参数', focusDevice));
    var aboutLink = APP.el('a', 'btn', '查看数据覆盖范围');
    aboutLink.href = 'about.html#coverage';
    actions.appendChild(aboutLink);
    box.appendChild(actions);

    box.appendChild(APP.el('p', 'state__note', '本期条目已依据 GB 50150-2016、DL/T 596-2021 原文核对录入，但只覆盖部分「设备 × 电压档位 × 条件项」组合；超出覆盖范围不代表标准中没有对应试验，完整项目请查阅标准原文。'));
    return box;
  }

  function renderFilterEmpty() {
    var box = APP.el('div', 'state');
    box.appendChild(APP.el('p', 'state__title', '当前筛选下没有可显示的条目'));
    box.appendChild(APP.el('p', 'state__text', '当前筛选：' + FILTER_LABEL[state.filter] + ' — 清除筛选即可看到全部条目。'));
    var actions = APP.el('div', 'state__actions');
    actions.appendChild(makeStateButton('清除筛选', function () { setFilter('all'); }));
    actions.appendChild(makeStateButton('修改条件', focusDevice));
    box.appendChild(actions);
    return box;
  }

  function makeStateButton(text, handler) {
    var btn = APP.el('button', 'btn', text);
    btn.type = 'button';
    btn.addEventListener('click', handler);
    return btn;
  }

  function setFilter(value) {
    state.filter = value;
    var inputs = doc.querySelectorAll('input[name="filter"]');
    for (var i = 0; i < inputs.length; i++) {
      inputs[i].checked = (inputs[i].value === value);
    }
    renderResults();
    syncPrintStamp();
  }

  function renderResults() {
    if (!els.body) { return; }
    var all = state.all;
    var handover = 0, preventive = 0;
    all.forEach(function (it) { if (it.type === 'preventive') { preventive++; } else { handover++; } });
    var visible = filterItems(all);

    if (state.filter === 'all') {
      setCount('共找到 ' + all.length + ' 条试验项目', '（交接 ' + handover + ' 条 · 预防 ' + preventive + ' 条）');
    } else {
      setCount('当前显示 ' + visible.length + ' 条 / 共 ' + all.length + ' 条',
        '（交接 ' + handover + ' 条 · 预防 ' + preventive + ' 条）');
    }

    setActionsEnabled(visible.length > 0);
    APP.clear(els.body);

    if (!all.length) {
      els.body.appendChild(renderNoMatch());
      return;
    }
    if (!visible.length) {
      els.body.appendChild(renderFilterEmpty());
      return;
    }

    var groups = buildGroups(visible);
    groups.forEach(function (g) {
      var section = APP.el('section', 'group group--' + g.mod);
      var head = APP.el('h2', 'group-head');
      var bar = APP.el('span', 'group-head__bar');
      bar.setAttribute('aria-hidden', 'true');
      head.appendChild(bar);
      head.appendChild(APP.el('span', 'group-head__title', g.title));
      head.appendChild(APP.el('span', 'group-head__count', '· ' + g.items.length + ' 项'));
      section.appendChild(head);

      var list = APP.el('div', 'card-list');
      g.items.forEach(function (it) { list.appendChild(buildCard(it)); });
      section.appendChild(list);
      els.body.appendChild(section);
    });
  }

  /* ── 卡片 ─────────────────────────────────────────────────────────────── */
  function block(labelText, text, extraClass) {
    var wrap = APP.el('div', 'block' + (extraClass ? ' ' + extraClass : ''));
    wrap.appendChild(APP.el('h4', 'block__label', labelText));
    wrap.appendChild(APP.el('p', 'block__text', text || '—'));
    return wrap;
  }

  function buildCard(it) {
    var mod = it.type === 'preventive' ? 'preventive' : 'handover';
    var isExample = it.source_status !== 'verified';
    var isOpen = !!state.open[it.id];
    var panelId = 'clause-panel-' + it.id;

    var card = APP.el('article', 'test-card test-card--' + mod);
    card.setAttribute('data-item-id', it.id);
    card.setAttribute('data-type', it.type);

    var head = APP.el('div', 'test-card__head');
    head.appendChild(APP.el('h3', 'test-card__title', it.item_name));
    head.appendChild(APP.el('span', 'badge badge--' + mod, TYPE_LABEL[mod]));
    if (isExample) { head.appendChild(APP.el('span', 'chip chip--example', '示例 · 待核对')); }
    card.appendChild(head);

    if (it.type === 'preventive') {
      var period = APP.el('div', 'period-row');
      period.appendChild(APP.el('span', 'period-row__label', '试验周期'));
      period.appendChild(APP.el('span', 'period-row__value', it.period || '—'));
      card.appendChild(period);
    }

    card.appendChild(block('试验方法', it.method));
    card.appendChild(block('判断标准', it.criteria, 'block--criteria'));

    var clauseWrap = APP.el('div', 'clause');
    var btn = APP.el('button', 'clause-toggle');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    btn.setAttribute('aria-controls', panelId);
    btn.appendChild(APP.el('span', 'clause-toggle__label', '依据条款'));
    btn.appendChild(APP.el('span', 'clause-toggle__value', it.standard + ' · ' + it.clause));
    var caret = APP.el('span', 'clause-toggle__caret', isOpen ? '收起 ▴' : '展开 ▾');
    btn.appendChild(caret);

    var panel = APP.el('div', 'clause-panel');
    panel.id = panelId;
    if (!isOpen) { panel.hidden = true; }
    panel.appendChild(APP.el('p', 'clause-panel__label', '条文摘要'));
    panel.appendChild(APP.el('p', 'clause-panel__text', it.clause_summary || '标准正文未附条文摘要'));
    if (isExample) {
      panel.appendChild(APP.el('p', 'clause-panel__note',
        '本条为示例占位数据：条款号、条文摘要、试验方法、判断标准与试验周期均未依据标准原文核对，不可作为出处或判据引用。'));
    }

    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
      panel.hidden = open;
      caret.textContent = open ? '展开 ▾' : '收起 ▴';
      state.open[it.id] = !open;
    });

    clauseWrap.appendChild(btn);
    clauseWrap.appendChild(panel);
    card.appendChild(clauseWrap);

    return card;
  }

  /* ── 条件描述（空态 / 打印页头共用） ─────────────────────────────────── */
  function voltageLabel() {
    var dev = currentDevice();
    if (!dev) { return ''; }
    if (dev.voltage_agnostic) { return '不区分电压等级'; }
    for (var i = 0; i < dev.voltages.length; i++) {
      if (dev.voltages[i].value === state.voltage) { return dev.voltages[i].label; }
    }
    return '';
  }

  function conditionParts() {
    var dev = currentDevice();
    if (!dev) { return []; }
    var parts = [];
    (dev.conditions || []).forEach(function (c, idx) {
      var val = state.conditions[c.id];
      var label = '';
      (c.options || []).forEach(function (op) { if (op.value === val) { label = op.label; } });
      if (!label) { return; }
      parts.push(idx === 0 ? label : (c.label + '：' + label));
    });
    return parts;
  }

  function describeConditions() {
    var dev = currentDevice();
    if (!dev) { return ''; }
    var parts = [dev.label, voltageLabel()].concat(conditionParts());
    return parts.filter(Boolean).join(' · ');
  }

  /* ── 焦点与重置 ───────────────────────────────────────────────────────── */
  function focusDevice() {
    if (els.formCard && els.formCard.scrollIntoView) {
      els.formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (els.device) { els.device.focus(); }
  }

  function resetAll() {
    state.deviceId = '';
    state.voltage = '';
    state.conditions = {};
    state.open = {};
    state.all = [];
    if (state.timer) { global.clearTimeout(state.timer); state.timer = null; }

    els.device.value = '';
    els.voltageField.hidden = true;
    APP.clear(els.voltageSelect);
    APP.clear(els.condFields);
    state.condDefs = [];
    setVoltageHint('', true);
    updateMissingHint();
    setFilter('all');
    renderInitial();
    syncPrintStamp();
    focusDevice();
  }

  /* ── 打印 ─────────────────────────────────────────────────────────────── */
  function doPrint() {
    if (!visibleOrdered().length) { return; }
    syncPrintStamp();
    global.print();
  }

  function syncPrintStamp() {
    if (!els.printCond) { return; }
    var o = APP.options();
    var meta = o ? (o.meta || {}) : {};
    var version = meta.version || '—';
    var stamp = APP.stampMinute(new Date());
    var all = state.all;
    var visible = filterItems(all);
    var allHandover = 0, allPreventive = 0, handover = 0, preventive = 0;
    all.forEach(function (it) { if (it.type === 'preventive') { allPreventive++; } else { allHandover++; } });
    visible.forEach(function (it) { if (it.type === 'preventive') { preventive++; } else { handover++; } });

    var cond = describeConditions() || '尚未选择参数';
    els.printCond.textContent = cond + ' ｜ 筛选：' + FILTER_LABEL[state.filter] +
      ' ｜ 数据版本 ' + version + ' ｜ ' + stamp;

    var countText = (state.filter === 'all')
      ? ('共 ' + all.length + ' 条（交接 ' + allHandover + ' 条 · 预防 ' + allPreventive + ' 条）')
      : ('当前显示 ' + visible.length + ' 条 / 共 ' + all.length + ' 条（本页交接 ' + handover + ' 条 · 预防 ' + preventive + ' 条）');

    els.printMeta.textContent = '分组：' + GROUP_LABEL[state.group] + ' ｜ ' + countText +
      ' ｜ 数据更新日期 ' + (meta.updated || '—');

    if (els.printFlag) {
      var isExample = meta.status !== 'verified';
      els.printFlag.hidden = !isExample;
      els.printFlag.textContent = '当前数据为示例占位，非标准条文；条款号、试验周期与判断标准均未核对，不可作为出处或判据引用。';
    }

    APP.clear(els.printFoot);
    var footSource = '数据来源：GB 50150-2016《电气装置安装工程 电气设备交接试验标准》、DL/T 596-2021《电力设备预防性试验规程》';
    if (meta.status !== 'verified') { footSource += '；本页为示例占位数据'; }
    els.printFoot.appendChild(APP.el('p', 'print-foot__line', footSource + '。'));
    els.printFoot.appendChild(APP.el('p', 'print-foot__line',
      '数据版本 ' + version + ' ｜ 数据更新日期 ' + (meta.updated || '—') + ' ｜ 生成时间 ' + stamp));
    els.printFoot.appendChild(APP.el('p', 'print-foot__line',
      '内容仅供参考，以标准正式文本为准。试验项目、周期与合格判据的最终确定，应由具备相应资质的人员依据标准正式文本及现场实际条件判断。'));

    renderReport();
  }

  /* ── 报告表（打印视图 / 导出报告表） ───────────────────────────────────
     结构与栏目全部取自 data/report.js：
       报告表号表名（DL/T 5293-2013）+ 对应记录表（SH/T 3543-2017 附录E）
       → 表头字段（工程名称 / 单位工程名称 / 设备名称 / 型号 / 位号 / 试验日期 / 环境条件 / 试验依据 / 试验仪器）
       → 主体表格（序号 / 试验项目 / 依据标准及条款 / 试验结果 / 单项结论 / 备注）
       → 结论栏 → 签署栏（试验人 / 审核人 / 批准人 + 日期）→ 附页说明
     「试验结果」「单项结论」「备注」三栏留空，供打印后填写实测数据；
     各项试验方法、判断标准与条文摘要见后附「试验项目条文摘要」页（原来的结果卡片即作为附页保留）。 */
  function reportDef() {
    return (APP.report && APP.report()) ? APP.report() : null;
  }

  function readReportFields() {
    var out = {};
    if (!els.reportFields) { return out; }
    var inputs = els.reportFields.querySelectorAll('[data-report-field]');
    for (var i = 0; i < inputs.length; i++) {
      var k = inputs[i].getAttribute('data-report-field');
      out[k] = String(inputs[i].value == null ? '' : inputs[i].value).replace(/^\s+|\s+$/g, '');
    }
    return out;
  }

  function reportForm() {
    var rp = reportDef();
    if (!rp) { return null; }
    var list = rp.forms || [];
    var fallback = null;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.device !== state.deviceId) { continue; }
      if (!f.when) { if (!fallback) { fallback = f; } continue; }
      var ok = true;
      for (var k in f.when) {
        if (!Object.prototype.hasOwnProperty.call(f.when, k)) { continue; }
        if (state.conditions[k] !== f.when[k]) { ok = false; break; }
      }
      if (ok) { return f; }
    }
    return fallback;
  }

  var REPORT_WIDE = { test_basis: true, instruments: true };

  function renderReportHead(rp, f, form) {
    var host = els.reportHead;
    APP.clear(host);

    var title = '交接试验报告';
    if (form && form.dlt) { title = 'DL/T 5293-2013　' + form.dlt.no + '　' + form.dlt.title; }
    host.appendChild(APP.el('p', 'report-head__title', title));
    if (form && form.sh) {
      host.appendChild(APP.el('p', 'report-head__sub',
        '对应记录表：SH/T 3543-2017 附录E　' + form.sh.no + '　' + form.sh.title));
    }
    if (form && form.dlt_also && form.dlt_also.length) {
      host.appendChild(APP.el('p', 'report-head__sub', '相关报告表：' + form.dlt_also.join('；')));
    }
    if (form && form.dlt_note) {
      host.appendChild(APP.el('p', 'report-head__note', form.dlt_note));
    }
    if (form && form.sh_note) {
      host.appendChild(APP.el('p', 'report-head__note', form.sh_note));
    }
    host.appendChild(APP.el('p', 'report-head__cond', '查询条件：' + (describeConditions() || '尚未选择参数')));

    var fields = (rp.header_fields || []).filter(function (h) { return h.group !== '封面'; });
    var cover = (rp.header_fields || []).filter(function (h) { return h.group === '封面'; });
    var table = APP.el('table', 'report-head__table');
    var tbody = doc.createElement('tbody');
    var i = 0;
    while (i < fields.length) {
      var a = fields[i];
      var tr = doc.createElement('tr');
      if (REPORT_WIDE[a.key]) {
        var th = APP.el('th', null, a.label);
        var td = APP.el('td', null, f[a.key] || '');
        td.colSpan = 3;
        tr.appendChild(th); tr.appendChild(td);
        i += 1;
      } else {
        var b = fields[i + 1];
        tr.appendChild(APP.el('th', null, a.label));
        tr.appendChild(APP.el('td', null, f[a.key] || ''));
        if (b && !REPORT_WIDE[b.key]) {
          tr.appendChild(APP.el('th', null, b.label));
          tr.appendChild(APP.el('td', null, f[b.key] || ''));
          i += 2;
        } else {
          tr.appendChild(APP.el('th', null, ''));
          tr.appendChild(APP.el('td', null, ''));
          i += 1;
        }
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    host.appendChild(table);

    if (cover.length) {
      var parts = [];
      cover.forEach(function (h) { parts.push(h.label + '：' + (f[h.key] || '')); });
      host.appendChild(APP.el('p', 'report-head__sub', '封面（SH/T 3543—G501 电气设备交接试验记录首页）：' + parts.join('　｜　')));
    }
  }

  function renderReportBody(rp, items) {
    var table = els.reportTable;
    APP.clear(table);
    var cols = rp.columns || [];
    if (!cols.length) { return; }

    var thead = doc.createElement('thead');
    var hrow = doc.createElement('tr');
    cols.forEach(function (c) { hrow.appendChild(APP.el('th', 'report-table__th--' + c.key, c.label)); });
    thead.appendChild(hrow);
    table.appendChild(thead);

    var tbody = doc.createElement('tbody');
    items.forEach(function (it, idx) {
      var tr = doc.createElement('tr');
      cols.forEach(function (c) {
        var text = '';
        if (c.key === 'no') { text = String(idx + 1); }
        else if (c.key === 'item') { text = it.item_name; }
        else if (c.key === 'clause') { text = it.standard + ' · ' + it.clause; }
        else if (c.key === 'method') { text = it.method || ''; }
        else if (c.key === 'criteria') { text = it.criteria || ''; }
        else { text = ''; }
        var td = APP.el('td', 'report-table__td--' + c.key, text);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
  }

  function renderReportTail(rp, f, items) {
    APP.clear(els.reportConclusion);
    var conclLabel = (rp.conclusion && rp.conclusion.label) ? rp.conclusion.label : '结论';
    els.reportConclusion.appendChild(APP.el('span', 'report-conclusion__label', conclLabel + '（合格与否及必要说明）：'));
    els.reportConclusion.appendChild(APP.el('span', 'report-conclusion__value', f.conclusion || ''));

    APP.clear(els.reportSign);
    (rp.sign_fields || []).forEach(function (s) {
      var item = APP.el('div', 'report-sign__item');
      item.appendChild(APP.el('span', 'report-sign__label', s.label + '：'));
      item.appendChild(APP.el('span', 'report-sign__value', f[s.key] || ''));
      item.appendChild(APP.el('span', 'report-sign__date', '日期：' + (f[s.dateKey] || '')));
      els.reportSign.appendChild(item);
    });

    APP.clear(els.reportAttach);
    els.reportAttach.appendChild(APP.el('p', 'report-attach__line',
      '附页与说明：本报告表列出 ' + items.length + ' 项试验项目；各项依据条款、条文摘要、试验方法与判断标准见后附「试验项目条文摘要」页。'));
    els.reportAttach.appendChild(APP.el('p', 'report-attach__line',
      'DL/T 5293-2013 第2.0.2条要求：试验项目记录实测数据、试验标准有要求的环境温度或被测物温度与湿度、试验日期、试验仪器及仪表的名称/规格/编号；结论为合格与否及必要说明。'));
    if (rp.sh_note) {
      els.reportAttach.appendChild(APP.el('p', 'report-attach__line', rp.sh_note));
    }
  }

  function renderReport() {
    if (!els.reportHead) { return; }
    var rp = reportDef();
    APP.clear(els.reportHead);
    APP.clear(els.reportTable);
    APP.clear(els.reportConclusion);
    APP.clear(els.reportSign);
    APP.clear(els.reportAttach);
    var items = visibleOrdered();
    if (els.reportAttachTitle) { els.reportAttachTitle.hidden = !items.length; }
    if (!rp || !items.length) { return; }
    var f = readReportFields();
    var form = reportForm();
    renderReportHead(rp, f, form);
    renderReportBody(rp, items);
    renderReportTail(rp, f, items);
  }

  /* ── 导出 CSV ─────────────────────────────────────────────────────────── */
  function visibleOrdered() {
    var visible = filterItems(state.all);
    if (!visible.length) { return []; }
    var out = [];
    buildGroups(visible).forEach(function (g) {
      g.items.forEach(function (it) { out.push(it); });
    });
    return out;
  }

  function exportCsv() {
    var items = visibleOrdered();
    if (!items.length) { return; }

    var dev = currentDevice();
    var rows = [['序号', '试验项目名称', '类型', '依据标准', '依据条款号', '条文摘要', '试验周期', '试验方法', '判断标准要点', '子系统']];
    items.forEach(function (it, i) {
      rows.push([
        i + 1,
        it.item_name,
        TYPE_LABEL[it.type === 'preventive' ? 'preventive' : 'handover'],
        it.standard,
        it.clause,
        it.clause_summary || '',
        it.type === 'preventive' ? (it.period || '') : '',
        it.method,
        it.criteria,
        it.subsystem || SECTION_LABEL
      ]);
    });

    var csv = '\ufeff' + APP.toCsv(rows);
    var fileName = APP.safeFileName(dev ? dev.label : '查询') + '_' +
      APP.safeFileName(voltageLabel() || '不区分电压等级') + '_' +
      APP.stampCompact() + '.csv';

    try {
      var nav = global.navigator || {};
      if (nav.msSaveBlob) {
        nav.msSaveBlob(new global.Blob([csv], { type: 'text/csv;charset=utf-8' }), fileName);
        showToast('已导出 ' + fileName + '（当前可见 ' + items.length + ' 条）');
        return;
      }
      var urlApi = global.URL || global.webkitURL;
      if (!urlApi || !urlApi.createObjectURL || !global.Blob) {
        throw new Error('no blob support');
      }
      var blob = new global.Blob([csv], { type: 'text/csv;charset=utf-8' });
      var url = urlApi.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      a.style.display = 'none';
      doc.body.appendChild(a);
      a.click();
      global.setTimeout(function () {
        if (a.parentNode) { a.parentNode.removeChild(a); }
        urlApi.revokeObjectURL(url);
      }, 1500);
      showToast('已导出 ' + fileName + '（当前可见 ' + items.length + ' 条，UTF-8 带 BOM）');
    } catch (err) {
      showToast('当前环境不支持直接下载：请改用「打印」另存为 PDF，或把站点放到浏览器/本地服务中打开后重试。', true);
    }
  }

  /* ── 导出报告表（CSV，按报告表栏目顺序） ─────────────────────────────── */
  function downloadCsv(csv, fileName) {
    var nav = global.navigator || {};
    if (nav.msSaveBlob) {
      nav.msSaveBlob(new global.Blob([csv], { type: 'text/csv;charset=utf-8' }), fileName);
      return true;
    }
    var urlApi = global.URL || global.webkitURL;
    if (!urlApi || !urlApi.createObjectURL || !global.Blob) { return false; }
    var blob = new global.Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = urlApi.createObjectURL(blob);
    var a = doc.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    doc.body.appendChild(a);
    a.click();
    global.setTimeout(function () {
      if (a.parentNode) { a.parentNode.removeChild(a); }
      urlApi.revokeObjectURL(url);
    }, 1500);
    return true;
  }

  function exportReportCsv() {
    var items = visibleOrdered();
    if (!items.length) { return; }
    var rp = reportDef();
    if (!rp) {
      showToast('未取到报告格式数据（data/report.js），无法导出报告表。', true);
      return;
    }
    var f = readReportFields();
    var form = reportForm();
    var dev = currentDevice();
    var meta = APP.options() ? (APP.options().meta || {}) : {};
    var rows = [];

    /* 1) 报告表头：表号表名 + 表头字段（顺序按 data/report.js 的 header_fields） */
    rows.push(['交接试验报告（按 DL/T 5293-2013 报告表格式）']);
    if (form && form.dlt) { rows.push(['报告表', 'DL/T 5293-2013 ' + form.dlt.no + ' ' + form.dlt.title]); }
    if (form && form.sh) { rows.push(['对应记录表', 'SH/T 3543-2017 附录E ' + form.sh.no + ' ' + form.sh.title]); }
    if (form && form.dlt_also && form.dlt_also.length) { rows.push(['相关报告表', form.dlt_also.join('；')]); }
    if (form && form.dlt_note) { rows.push(['说明', form.dlt_note]); }
    if (form && form.sh_note) { rows.push(['说明', form.sh_note]); }
    rows.push(['查询条件', describeConditions()]);
    (rp.header_fields || []).forEach(function (h) { rows.push([h.label, f[h.key] || '']); });
    rows.push([]);

    /* 2) 主体表格：栏目顺序取自 data/report.js 的 columns */
    var cols = rp.columns || [];
    rows.push(cols.map(function (c) { return c.label; }));
    items.forEach(function (it, idx) {
      rows.push(cols.map(function (c) {
        if (c.key === 'no') { return idx + 1; }
        if (c.key === 'item') { return it.item_name; }
        if (c.key === 'clause') { return it.standard + ' · ' + it.clause; }
        if (c.key === 'method') { return it.method || ''; }
        if (c.key === 'criteria') { return it.criteria || ''; }
        return '';
      }));
    });
    rows.push([]);

    /* 3) 结论栏与签署栏 */
    var conclLabel = (rp.conclusion && rp.conclusion.label) ? rp.conclusion.label : '结论';
    rows.push([conclLabel + '（合格与否及必要说明）', f.conclusion || '']);
    (rp.sign_fields || []).forEach(function (s) {
      rows.push([s.label, f[s.key] || '', '日期', f[s.dateKey] || '']);
    });
    rows.push(['数据版本', meta.version || '—', '生成时间', APP.stampMinute(new Date())]);

    var csv = '\ufeff' + APP.toCsv(rows);
    var fileName = '报告表_' + APP.safeFileName(dev ? dev.label : '查询') + '_' +
      APP.safeFileName(voltageLabel() || '不区分电压等级') + '_' + APP.stampCompact() + '.csv';
    try {
      if (downloadCsv(csv, fileName)) {
        showToast('已导出 ' + fileName + '（报告表 ' + items.length + ' 项，UTF-8 带 BOM）');
      } else {
        throw new Error('no blob support');
      }
    } catch (err) {
      showToast('当前环境不支持直接下载：请改用「打印」另存为 PDF，或把站点放到浏览器/本地服务中打开后重试。', true);
    }
  }

  var toastTimer = null;
  function showToast(text, isError) {
    if (!els.toast) { return; }
    els.toast.textContent = text;
    els.toast.className = 'toast is-visible' + (isError ? ' toast--error' : '');
    if (toastTimer) { global.clearTimeout(toastTimer); }
    toastTimer = global.setTimeout(function () {
      els.toast.className = 'toast' + (isError ? ' toast--error' : '');
    }, 3600);
  }

  /* ── 运行 ─────────────────────────────────────────────────────────────── */
  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(window);
