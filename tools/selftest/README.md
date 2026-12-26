# 自测页面（浏览器里跑，不是站点页面）

两个页面把 `query.html` 放进 iframe，用脚本驱动下拉/单选/按钮，逐项断言并把结果显示成一页 PASS / FAIL 清单。
**必须通过本地静态服务打开**（脚本要读同源 iframe 的 DOM 并 `fetch` 样式表，`file://` 下做不了）。

```powershell
powershell -ExecutionPolicy Bypass -File tools\serve.ps1 -Port 8123
```

| 打开地址 | 覆盖内容 | 断言数 |
| --- | --- | --- |
| `http://localhost:8123/tools/selftest/query-selftest.html` | 初始态、动态条件项、缺项提示、自动查询、计数、条款展开、筛选、两种分组、切换设备重置、不区分电压设备、筛选为空、重置与焦点、无自由文本控件、纯文本渲染（XSS 用例）、CSV 工具、数据缺失降级 | 73 |
| `http://localhost:8123/tools/selftest/export-print-mobile-selftest.html` | 导出 CSV（字节级 BOM、10 列列序、RFC 4180 转义、文件名、筛选后导出）、打印样式（把 `@media print` 规则提升为 screen 后用 `getComputedStyle` 断言隐藏/可见/不跨页）、375px 三页无横向滚动 | 41 |

说明：

- 页面只读不改：不会改动仓库里的任何文件。
- 改了 `query.html` / `assets/js/query.js` / `data/*.js` 后重新打开这两个地址即可回归。
- 打印为「样式模拟」（不是真实打印预览）：把 `@media print` 内的规则当作 screen 规则注入，用来验证哪些元素被隐藏、哪些保留。
- 断言口径与结果解读见 `docs/验收自检.md`。
