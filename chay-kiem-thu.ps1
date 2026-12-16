# Run the automated tests in headless Chrome/Edge and print the result.
param([int]$Port = 8123)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$browsers = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { $_ -and (Test-Path $_) }
if (-not $browsers) { Write-Host "Khong tim thay Chrome/Edge. Hay chay chay-demo.bat roi mo http://localhost:8000/tests/"; exit 2 }
$srv = Start-Process powershell -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-File","`"$root\server.ps1`"","-Port",$Port -WindowStyle Hidden -PassThru
try {
  Start-Sleep -Seconds 2
  $profileDir = Join-Path $env:TEMP "mocLan-test-profile"
  $dom = & $browsers[0] --headless=new --disable-gpu --no-first-run --user-data-dir="$profileDir" --virtual-time-budget=15000 --dump-dom "http://localhost:$Port/tests/index.html" 2>$null | Out-String
  $m = [regex]::Match($dom, 'id="summary"[^>]*>([^<]*)<')
  $rows = [regex]::Matches($dom, '<tr><td>([^<]*)</td><td>([^<]*)</td><td[^>]*>([^<]*)</td></tr>')
  foreach ($r in $rows) { if ($r.Groups[1].Value.StartsWith('$')) { continue } "{0,-12} {1,-6} {2}" -f $r.Groups[1].Value, ($(if ($r.Groups[3].Value.StartsWith('L')) { 'LOI' } else { 'DAT' })), $r.Groups[2].Value
    if ($r.Groups[3].Value.StartsWith('L')) { "             -> " + $r.Groups[3].Value } }
  Write-Host ""
  if ($m.Success) { Write-Host ("KET QUA: " + $m.Groups[1].Value); if ($m.Groups[1].Value -like 'PASS*') { $code = 0 } else { $code = 1 } }
  else { Write-Host "Khong doc duoc ket qua kiem thu."; $code = 3 }
} finally { Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue }
exit $code
