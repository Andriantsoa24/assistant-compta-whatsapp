param(
  [string]$Token = "",
  [string]$WebhookUrl = "https://monitors-tobago-latex-events.trycloudflare.com/webhooks/whapi",
  [string]$ApiBase = "https://gate.whapi.cloud"
)

$ErrorActionPreference = "Stop"

Write-Host "=== Whapi webhook setup ===" -ForegroundColor Cyan
Write-Host "Webhook URL: $WebhookUrl"
Write-Host ""

# 1. Try the command line parameter, then the clipboard.
if ([string]::IsNullOrWhiteSpace($Token)) {
  try {
    $clip = Get-Clipboard -Raw -ErrorAction Stop
    if ($clip) {
      $Token = $clip.Trim()
    }
  } catch {
    $Token = ""
  }
}

if ([string]::IsNullOrWhiteSpace($Token)) {
  Write-Host "Clipboard is empty or unreadable." -ForegroundColor Yellow
  $Token = (Read-Host "Paste your Whapi token (visible)").Trim()
}

$token = $Token.Trim()

Write-Host "Token length: $($token.Length)"
if ($token.Length -eq 0) {
  Write-Host "ERROR: the token is empty." -ForegroundColor Red
  exit 1
}

$clean = $token -match '^[A-Za-z0-9._-]+$'
Write-Host "Token characters OK: $clean"

if (-not $clean -or $token.Length -lt 20) {
  Write-Host "ERROR: this does not look like a Whapi token." -ForegroundColor Red

  if ($token -match '[\\"]' -or $token -match 'Projet' -or $token -match 'powershell') {
    Write-Host "You copied a Windows path or a command, NOT the API key." -ForegroundColor Yellow
    Write-Host "Go to https://panel.whapi.cloud/dashboard -> your channel -> copy the API key only."
  }

  if ($token.Length -le 10) {
    $codes = ($token.ToCharArray() | ForEach-Object { [int][char]$_ }) -join ","
    Write-Host "Character codes received: $codes"
  }

  $badChars = @()
  for ($i = 0; $i -lt $token.Length; $i++) {
    $ch = [string]$token[$i]
    if ($ch -notmatch '[A-Za-z0-9._-]') {
      $badChars += [pscustomobject]@{ Position = $i; Code = [int][char]$token[$i] }
    }
  }
  Write-Host "unexpected_chars=$($badChars.Count)"
  $badChars | Select-Object -First 25 | ForEach-Object {
    Write-Host "  pos=$($_.Position) code=$($_.Code)"
  }

  $candidates = [regex]::Matches($token, '[A-Za-z0-9._-]{20,}')
  Write-Host "candidates=$($candidates.Count)"
  foreach ($match in $candidates) {
    Write-Host "  candidate_length=$($match.Length) start=$($match.Index)"
  }

  Write-Host "Copy the token again from Whapi, then double-click the shortcut again."
  exit 1
}

# 2. Build the webhook payload.
$payload = @{
  webhooks = @(
    @{
      url    = $WebhookUrl
      mode   = "body"
      events = @(
        @{ type = "messages"; method = "post" }
      )
    }
  )
} | ConvertTo-Json -Depth 10

$jsonPath = Join-Path $env:TEMP "whapi-settings.json"
[System.IO.File]::WriteAllText($jsonPath, $payload, [System.Text.UTF8Encoding]::new($false))
Write-Host "JSON written to: $jsonPath"

function Invoke-WhapiCurl {
  param([string[]]$CurlArgs)

  $outFile = Join-Path $env:TEMP ("whapi-out-" + [guid]::NewGuid().ToString("N") + ".json")
  $fullArgs = @("-s", "-o", $outFile, "-w", "%{http_code}") + $CurlArgs
  $code = & curl.exe @fullArgs

  $body = ""
  if (Test-Path $outFile) {
    $body = Get-Content $outFile -Raw
    Remove-Item $outFile -Force
  }

  return [pscustomobject]@{ Code = $code; Body = $body }
}

Write-Host ""
Write-Host "--- GET /settings without token ---"
$r0 = Invoke-WhapiCurl @("-X", "GET", "$ApiBase/settings")
Write-Host "HTTP $($r0.Code)"
if ($r0.Body) { Write-Host $r0.Body }

Write-Host ""
Write-Host "--- GET /settings with token ---"
$r1 = Invoke-WhapiCurl @(
  "-X", "GET", "$ApiBase/settings",
  "-H", "Authorization: Bearer $token",
  "-H", "Accept: application/json"
)
Write-Host "HTTP $($r1.Code)"
if ($r1.Body) { Write-Host $r1.Body }

Write-Host ""
Write-Host "--- PATCH /settings (set webhook) ---"
$r2 = Invoke-WhapiCurl @(
  "-X", "PATCH", "$ApiBase/settings",
  "-H", "Authorization: Bearer $token",
  "-H", "Content-Type: application/json",
  "--data-binary", "@$jsonPath"
)
Write-Host "HTTP $($r2.Code)"
if ($r2.Body) { Write-Host $r2.Body }

Write-Host ""
if ($r2.Code -eq "200") {
  Write-Host "SUCCESS: webhook configured." -ForegroundColor Green
} else {
  Write-Host "FAILED: read the HTTP code and the body above." -ForegroundColor Red
}
