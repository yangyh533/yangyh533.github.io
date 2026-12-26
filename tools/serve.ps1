# ============================================================================
# Tiny local static file server for Windows PowerShell (no admin rights needed).
# Usage:  powershell -ExecutionPolicy Bypass -File tools\serve.ps1 [-Port 8123]
# Then open:  http://localhost:8123/index.html
# Double-clicking index.html also works; this script is only for http:// testing.
#
# Notes (v1.1):
#  - Serves one connection at a time (sequential), but never blocks long on an
#    idle socket: a connection that sends no request data within $IdleMs is
#    closed straight away, so browser "preconnect" sockets do not stall the
#    next real request (before: up to 3 s stall per idle socket).
#  - Read-only: only GET/HEAD are answered, paths are resolved inside $root.
# ============================================================================
param([int]$Port = 8123, [int]$IdleMs = 250)

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$rootFull = [System.IO.Path]::GetFullPath($root).TrimEnd('\')
$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.ico'  = 'image/x-icon'
  '.txt'  = 'text/plain; charset=utf-8'
  '.md'   = 'text/markdown; charset=utf-8'
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
try {
  $listener.Start()
} catch {
  Write-Host ("Port {0} not available: {1}" -f $Port, $_.Exception.Message)
  exit 1
}
Write-Host (("Serving {0} at http://localhost:{1}/index.html") -f $root, $Port)

while ($true) {
  $client = $listener.AcceptTcpClient()
  try {
    $stream = $client.GetStream()

    # Wait (briefly) for the request to actually arrive; drop idle preconnects.
    $deadline = [DateTime]::UtcNow.AddMilliseconds($IdleMs)
    while (-not $stream.DataAvailable -and [DateTime]::UtcNow -lt $deadline) {
      Start-Sleep -Milliseconds 5
    }
    if (-not $stream.DataAvailable) { continue }

    $stream.ReadTimeout = 2000
    $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII)
    $requestLine = $reader.ReadLine()
    while ($true) {
      $line = $reader.ReadLine()
      if ([string]::IsNullOrEmpty($line)) { break }
    }
    if (-not $requestLine) { continue }

    $parts = $requestLine.Split(' ')
    $method = if ($parts.Length -ge 1) { $parts[0] } else { 'GET' }
    $urlPath = if ($parts.Length -ge 2) { $parts[1] } else { '/' }
    $urlPath = $urlPath.Split('?')[0]
    if ($urlPath -eq '/') { $urlPath = '/index.html' }
    $rel = [System.Uri]::UnescapeDataString($urlPath).TrimStart('/').Replace('/', '\')
    $file = [System.IO.Path]::GetFullPath((Join-Path $rootFull $rel))

    $status = '200 OK'
    $body = $null
    $ctype = 'application/octet-stream'
    $head = $null
    if (($method -eq 'GET' -or $method -eq 'HEAD') -and
        $file.StartsWith($rootFull + '\') -and
        (Test-Path -LiteralPath $file -PathType Leaf)) {
      $body = [System.IO.File]::ReadAllBytes($file)
      $ext = [System.IO.Path]::GetExtension($file).ToLower()
      if ($mime.ContainsKey($ext)) { $ctype = $mime[$ext] }
    } else {
      $status = '404 Not Found'
      $body = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
      $ctype = 'text/plain; charset=utf-8'
    }

    $head = "HTTP/1.1 $status`r`nContent-Type: $ctype`r`nContent-Length: $($body.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"
    $headBytes = [System.Text.Encoding]::ASCII.GetBytes($head)
    $stream.Write($headBytes, 0, $headBytes.Length)
    if ($method -ne 'HEAD') { $stream.Write($body, 0, $body.Length) }
    $stream.Flush()
  } catch {
    # keep serving
  } finally {
    $client.Close()
  }
}
