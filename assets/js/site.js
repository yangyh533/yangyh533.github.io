/* ==========================================================================
   公共脚本（三个页面共用）
   - 读取 data/options.js 与 data/tests.js（挂载在 window 上的两个数据对象）
   - 填充页脚的「数据版本 / 更新日期」
   - 首页设备标签、说明页覆盖范围表（都由数据文件渲染，改数据即改页面）
   - 通用工具：时间格式、文件名清洗、CSV 生成
   所有数据一律用 textContent 写入，不拼 HTML 字符串。
   ========================================================================== */
(function (global) {
  'use strict';

  var APP = global.APP = global.APP || {};
  var doc = global.document;

  /* ── 数据访问 ─────────────────────────────────────────────────────────── */
  APP.options = function () {
    var o = global.APP_DATA_OPTIONS;
    return (o && o.devices) ? o : null;
  };
  APP.tests = function () {
    var t = global.APP_DATA_TESTS;
    return (t && t.items && t.items.length !== undefined) ? t : null;
  };
  /* 报告格式数据（data/report.js，选配：缺失时查询与打印仍可用，只是不输出报告表） */
  APP.report = function () {
    var r = global.APP_DATA_REPORT;
    return (r && r.forms && r.columns) ? r : null;
  };
  APP.dataReady = function () { return !!(APP.options() && APP.tests()); };

  APP.deviceById = function (id) {
    var o = APP.options();
    if (!o) { return null; }
    for (var i = 0; i < o.devices.length; i++) {
      if (o.devices[i].id === id) { return o.devices[i]; }
    }
    return null;
  };

  APP.typeLabel = function (type) {
    return type === 'preventive' ? '预防性试验' : '交接试验';
  };
  APP.standardOfType = function (type) {
    return type === 'preventive' ? 'DL/T 596-2021' : 'GB 50150-2016';
  };

  /* ── 小工具 ───────────────────────────────────────────────────────────── */
  APP.pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };

  /** 2026-12-17 21:05（本地时间，精确到分） */
  APP.stampMinute = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + APP.pad2(d.getMonth() + 1) + '-' + APP.pad2(d.getDate()) +
      ' ' + APP.pad2(d.getHours()) + ':' + APP.pad2(d.getMinutes());
  };

  /** 20261217-2105（用于文件名） */
  APP.stampCompact = function (d) {
    d = d || new Date();
    return '' + d.getFullYear() + APP.pad2(d.getMonth() + 1) + APP.pad2(d.getDate()) +
      '-' + APP.pad2(d.getHours()) + APP.pad2(d.getMinutes());
  };

  /** 文件名清洗：把 / \ : * ? " < > | 与空白替换为 - */
  APP.safeFileName = function (s) {
    return String(s == null ? '' : s)
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'export';
  };

  /** CSV 单元格转义（RFC 4180） */
  APP.csvCell = function (value) {
    var s = (value == null) ? '' : String(value);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };

  /** 二维数组 → CSV 文本（不含 BOM） */
  APP.toCsv = function (rows) {
    return rows.map(function (row) {
      return row.map(APP.csvCell).join(',');
    }).join('\r\n') + '\r\n';
  };

  APP.el = function (tag, className, text) {
    var node = doc.createElement(tag);
    if (className) { node.className = className; }
    if (text != null) { node.textContent = text; }
    return node;
  };

  APP.clear = function (node) {
    while (node && node.firstChild) { node.removeChild(node.firstChild); }
  };

  /* ── 页脚 / 全局提示 ──────────────────────────────────────────────────── */
  APP.fillMeta = function () {
    var o = APP.options();
    var meta = o ? (o.meta || {}) : {};
    var version = meta.version || '—';
    var updated = meta.updated || '—';
    var author = meta.author || '—';
    var nodes = doc.querySelectorAll('[data-meta="version"]');
    for (var i = 0; i < nodes.length; i++) { nodes[i].textContent = version; }
    nodes = doc.querySelectorAll('[data-meta="updated"]');
    for (var j = 0; j < nodes.length; j++) { nodes[j].textContent = updated; }
    nodes = doc.querySelectorAll('[data-meta="author"]');
    for (var a = 0; a < nodes.length; a++) { nodes[a].textContent = author; }

    var isExample = (meta.status !== 'verified');
    var statusLabel = meta.status_label || (isExample ? '示例占位（待核对）' : '已核对标准数据');
    nodes = doc.querySelectorAll('[data-meta="status"]');
    for (var s = 0; s < nodes.length; s++) { nodes[s].textContent = statusLabel; }

    nodes = doc.querySelectorAll('[data-example-notice]');
    for (var k = 0; k < nodes.length; k++) {
      nodes[k].hidden = !isExample;
      if (isExample && meta.notice) {
        var target = nodes[k].querySelector('[data-example-notice-text]');
        if (target) { target.textContent = meta.notice; }
      }
    }
  };

  /* ── 首页：设备标签 ───────────────────────────────────────────────────── */
  APP.renderDeviceChips = function () {
    var host = doc.querySelector('[data-device-chips]');
    var o = APP.options();
    if (!host || !o) { return; }
    APP.clear(host);
    o.devices.forEach(function (d) {
      host.appendChild(APP.el('span', 'chip chip--plain', d.label));
    });
  };

  /* ── 说明页：覆盖范围表 ───────────────────────────────────────────────── */
  APP.renderCoverage = function () {
    var host = doc.querySelector('[data-coverage-table]');
    var o = APP.options();
    var t = APP.tests();
    if (!host || !o || !t) { return; }

    var table = APP.el('table', 'data-table');
    var thead = doc.createElement('thead');
    var hrow = doc.createElement('tr');
    ['设备类型', '电压等级档位', '条件项', '条目数（交接 / 预防）'].forEach(function (h) {
      hrow.appendChild(APP.el('th', null, h));
    });
    thead.appendChild(hrow);
    table.appendChild(thead);

    var tbody = doc.createElement('tbody');
    o.devices.forEach(function (d) {
      var handover = 0, preventive = 0;
      t.items.forEach(function (it) {
        if (it.device !== d.id) { return; }
        if (it.type === 'preventive') { preventive++; } else { handover++; }
      });

      var tr = doc.createElement('tr');

      var td1 = APP.el('td', null, d.label);
      td1.setAttribute('data-th', '设备类型');

      var td2 = APP.el('td', null, d.voltage_agnostic
        ? '不区分电压等级'
        : d.voltages.map(function (v) { return v.label; }).join('、'));
      td2.setAttribute('data-th', '电压档位');

      var td3 = APP.el('td', null, d.conditions.map(function (c) {
        return c.label + '（' + c.options.map(function (op) { return op.label; }).join(' / ') + '）';
      }).join('；'));
      td3.setAttribute('data-th', '条件项');

      var td4 = APP.el('td', 'num', handover + ' / ' + preventive);
      td4.setAttribute('data-th', '条目数');

      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    APP.clear(host);
    host.appendChild(table);
  };

  /* ── 说明页：未覆盖清单 ───────────────────────────────────────────────── */
  APP.renderNotCovered = function () {
    var o = APP.options();
    if (!o) { return; }
    var meta = o.meta || {};
    var hostD = doc.querySelector('[data-not-covered-devices]');
    var hostV = doc.querySelector('[data-not-covered-voltages]');
    if (hostD && meta.not_covered) {
      APP.clear(hostD);
      meta.not_covered.forEach(function (s) { hostD.appendChild(APP.el('li', null, s)); });
    }
    if (hostV && meta.not_covered_voltages) {
      APP.clear(hostV);
      meta.not_covered_voltages.forEach(function (s) { hostV.appendChild(APP.el('li', null, s)); });
    }
  };

  /* ── 启动 ─────────────────────────────────────────────────────────────── */
  APP.initChrome = function () {
    APP.fillMeta();
    APP.renderDeviceChips();
    APP.renderCoverage();
    APP.renderNotCovered();
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', APP.initChrome);
  } else {
    APP.initChrome();
  }

})(window);
