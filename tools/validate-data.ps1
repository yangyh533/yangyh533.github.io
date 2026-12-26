# ============================================================================
# 数据校验脚本（Windows PowerShell 5.1+，只读不改文件）
# 用法：在项目根目录执行   powershell -ExecutionPolicy Bypass -File tools\validate-data.ps1
# 校验 data/options.js 与 data/tests.js（取其 JSON 部分），按《需求规格》FR-DATA-03 逐项检查。
# ============================================================================
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

function Read-DataFile($rel) {
  $raw = Get-Content -Raw -Encoding UTF8 (Join-Path $root $rel)
  $raw = [regex]::Replace($raw, '/\*[\s\S]*?\*/', '')   # 去掉注释块，再取 JSON 主体
  $start = $raw.IndexOf('{')
  $end = $raw.LastIndexOf('}')
  if ($start -lt 0 -or $end -lt 0) { throw "$rel 里找不到 JSON 对象" }
  return ($raw.Substring($start, $end - $start + 1) | ConvertFrom-Json)
}

$opt   = Read-DataFile 'data\options.js'
$tests = Read-DataFile 'data\tests.js'

$errors = New-Object System.Collections.Generic.List[string]
$warns  = New-Object System.Collections.Generic.List[string]
function Fail($m) { $script:errors.Add($m) | Out-Null }
function Warn($m) { $script:warns.Add($m)  | Out-Null }

$devices = @{}
foreach ($d in $opt.devices) {
  if ($devices.ContainsKey($d.id)) { Fail "设备 id 重复：$($d.id)" }
  $devices[$d.id] = $d
  if ($d.conditions.Count -lt 1 -or $d.conditions.Count -gt 2) { Fail "设备 $($d.id) 条件项数量应为 1~2，实际 $($d.conditions.Count)" }
  $condIds = @($d.conditions | ForEach-Object { $_.id })
  foreach ($c in $d.conditions) {
    $vals = @($c.options | ForEach-Object { $_.value })
    $dup = $vals | Group-Object | Where-Object { $_.Count -gt 1 }
    if ($dup) { Fail "设备 $($d.id) 条件项 $($c.id) 选项值重复：$($dup.Name -join ',')" }
  }
}
$allowedStandards = @('GB 50150-2016', 'DL/T 596-2021', 'DL/T 5293-2013')
$allowedTypes     = @('handover', 'preventive')

$ids = @{}
$clauseSeen = @{}
$hitDeviceVoltage = @{}
$txtCheckFields = @('item_name', 'clause', 'clause_summary', 'method', 'criteria', 'period', 'subsystem')

foreach ($it in $tests.items) {
  $id = $it.id
  if ($ids.ContainsKey($id)) { Fail "条目 id 重复：$id" }
  $ids[$id] = $true
  if ($id -notmatch '^[a-z0-9-]+$') { Fail "条目 id 不合规（应小写字母/数字/连字符）：$id" }

  if (-not $devices.ContainsKey($it.device)) { Fail "$id 的 device 无效：$($it.device)" ; continue }
  $dev = $devices[$it.device]
  $devVolt = @($dev.voltages | ForEach-Object { $_.value })
  $devConds = @{}
  foreach ($c in $dev.conditions) { $devConds[$c.id] = @($c.options | ForEach-Object { $_.value }) }

  if ($allowedStandards -notcontains $it.standard) { Fail "$id 的 standard 无效：$($it.standard)" }
  if ($allowedTypes -notcontains $it.type) { Fail "$id 的 type 无效：$($it.type)" }

  if (-not $it.voltages -or @($it.voltages).Count -eq 0) { Fail "$id 的 voltages 为空" }
  foreach ($v in $it.voltages) {
    if ($devVolt -notcontains $v) { Fail "$id 的电压档位 $v 不在设备 $($it.device) 的 voltages 内" }
    $hitDeviceVoltage["$($it.device)|$v"] = $true
  }

  foreach ($p in $it.conditions.PSObject.Properties) {
    if (-not $devConds.ContainsKey($p.Name)) { Fail "$id 的条件项 $($p.Name) 不在设备 $($it.device) 的 conditions 内" ; continue }
    foreach ($v in @($p.Value)) {
      if ($devConds[$p.Name] -notcontains $v) { Fail "$id 的条件取值 $($p.Name)=$v 不在选项内" }
    }
  }

  foreach ($f in @('item_name', 'clause', 'clause_summary', 'method', 'criteria')) {
    if (-not $it.$f -or "$($it.$f)".Trim() -eq '') { Fail "$id 缺少必填字段 $f" }
  }
  if (-not $it.sort_no -or $it.sort_no -le 0) { Fail "$id 的 sort_no 无效" }

  if ($it.type -eq 'handover' -and $null -ne $it.period) { Fail "$id 是交接试验，period 必须为 null" }
  if ($it.type -eq 'preventive' -and -not $it.period) { Fail "$id 是预防性试验，period 不能为空" }

  $ck = "$($it.standard)|$($it.clause)"
  if ($clauseSeen.ContainsKey($ck)) {
    if ($it.source_status -ne 'example') { Warn "同一条款号在多条记录中出现：$ck（$($clauseSeen[$ck]) / $id）——正式数据需按 TBD-08 区分" }
  } else { $clauseSeen[$ck] = $id }

  foreach ($f in $txtCheckFields) {
    $val = "$($it.$f)"
    if ($val -match '<\s*/?\s*[a-zA-Z][^>]*>') { Fail "$id 的 $f 含 HTML 标签" }
  }
}

foreach ($d in $opt.devices) {
  foreach ($v in $d.voltages) {
    $k = "$($d.id)|$($v.value)"
    if (-not $hitDeviceVoltage.ContainsKey($k)) { Fail "设备 $($d.id) 的电压档位 $($v.value) 没有任何条目（该档位不应出现在下拉中）" }
  }
}

# 覆盖提示：每个「设备 × 电压 × 条件项全组合」是否至少有一条命中
foreach ($d in $opt.devices) {
  $combos = @(@{})
  foreach ($c in $d.conditions) {
    $next = @()
    foreach ($base in $combos) {
      foreach ($o in $c.options) {
        $h = @{} + $base; $h[$c.id] = $o.value; $next += $h
      }
    }
    $combos = $next
  }
  foreach ($v in $d.voltages) {
    foreach ($combo in $combos) {
      $n = 0
      foreach ($it in $tests.items) {
        if ($it.device -ne $d.id) { continue }
        if (@($it.voltages) -notcontains $v.value) { continue }
        $ok = $true
        foreach ($p in $it.conditions.PSObject.Properties) {
          if (@($p.Value) -notcontains $combo[$p.Name]) { $ok = $false; break }
        }
        if ($ok) { $n++ }
      }
      if ($n -eq 0) { Warn "组合无命中：$($d.label) / $($v.label) / $(($combo.GetEnumerator() | ForEach-Object { $_.Value }) -join '+')" }
    }
  }
}

Write-Host ("设备数：{0}    条目数：{1}" -f $opt.devices.Count, $tests.items.Count)
Write-Host ("数据版本：{0}   更新日期：{1}" -f $opt.meta.version, $opt.meta.updated)
if ($warns.Count)  { Write-Host "`n提示（$($warns.Count)）："; $warns  | ForEach-Object { Write-Host "  - $_" } }
if ($errors.Count) { Write-Host "`n错误（$($errors.Count)）：" -ForegroundColor Red; $errors | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red } ; exit 1 }
Write-Host "`n校验通过：结构、外键、period 一致性、无 HTML 标签。" -ForegroundColor Green
exit 0
