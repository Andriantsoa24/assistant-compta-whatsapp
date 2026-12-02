#Requires -Version 5.1
<#
.SYNOPSIS
  Verifie en 10 secondes que tout est pret AVANT le test WhatsApp reel du Sprint 2b.

.DESCRIPTION
  A lancer juste avant de demander a quelqu'un d'envoyer les 2 messages
  ("Lasa 25000 solika" puis "Eny") vers 261385350625.

  Verifie :
    1. PostgreSQL (conteneur Docker)
    2. le serveur local http://127.0.0.1:3000/health
    3. le tunnel public (Cloudflare)
    4. la presence de WHAPI_TOKEN dans .env (sans jamais l'afficher)
    5. le mode d'envoi des reponses (off / dry / live)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\verifier-avant-test.ps1
#>
[CmdletBinding()]
param(
  [string]$TunnelUrl = "https://leone-toward-incl-kitty.trycloudflare.com"
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$project = Split-Path -Parent $PSScriptRoot
Set-Location $project

function Ok([string]$text) { Write-Host "OK    $text" -ForegroundColor Green }
function Ko([string]$text) { Write-Host "ECHEC $text" -ForegroundColor Red }
function Att([string]$text) { Write-Host "ATT.  $text" -ForegroundColor Yellow }

$fail = 0

Write-Host ""
Write-Host "1) PostgreSQL" -ForegroundColor Cyan
& docker exec assistant-compta-db psql -U compta -d compta -t -A -c "SELECT 1;" *> $null
if ($LASTEXITCODE -eq 0) { Ok "base de donnees joignable" }
else { Ko "base injoignable : ouvre Docker Desktop puis npm.cmd run db:up"; $fail++ }

Write-Host ""
Write-Host "2) Serveur local" -ForegroundColor Cyan
$local = & curl.exe -s -o NUL -w "%{http_code}" "http://127.0.0.1:3000/health"
if ($local -eq "200") { Ok "http://127.0.0.1:3000/health = 200" }
else { Ko "serveur local = $local : lance npx.cmd tsx src/server.ts"; $fail++ }

Write-Host ""
Write-Host "3) Tunnel Cloudflare" -ForegroundColor Cyan
$tunnel = & curl.exe -s -o NUL -w "%{http_code}" "$TunnelUrl/health"
if ($tunnel -eq "200") { Ok "$TunnelUrl/health = 200" }
else {
  Ko "tunnel = $tunnel"
  Write-Host "     Relance dans un 2e terminal :" -ForegroundColor Yellow
  Write-Host "     & `"$env:TEMP\cloudflared.exe`" tunnel --url http://localhost:3000 --protocol http2" -ForegroundColor Yellow
  Write-Host "     Puis mets a jour l'URL dans Whapi (script .\scripts\set-whapi-webhook.ps1)." -ForegroundColor Yellow
  $fail++
}

Write-Host ""
Write-Host "4) Configuration Whapi" -ForegroundColor Cyan
$envFile = Join-Path $project ".env"
$tokenValue = ""
if (Test-Path $envFile) {
  $line = Get-Content $envFile | Where-Object { $_ -match '^\s*WHAPI_TOKEN\s*=' } | Select-Object -First 1
  if ($line) { $tokenValue = ($line -replace '^\s*WHAPI_TOKEN\s*=\s*', '').Trim().Trim('"') }
}
if ($tokenValue -and $tokenValue.Length -ge 20 -and $tokenValue -notmatch 'ton_token') {
  Ok "WHAPI_TOKEN present dans .env (valeur non affichee, $($tokenValue.Length) caracteres)"
} else {
  Att "WHAPI_TOKEN absent : le bot ne pourra pas repondre dans WhatsApp (la base, elle, fonctionne)"
}

$mode = ""
if (Test-Path $envFile) {
  $lineMode = Get-Content $envFile | Where-Object { $_ -match '^\s*WHAPI_SEND_MODE\s*=' } | Select-Object -First 1
  if ($lineMode) { $mode = ($lineMode -replace '^\s*WHAPI_SEND_MODE\s*=\s*', '').Trim() }
}
if (-not $mode) { if ($tokenValue) { $mode = "live (automatique)" } else { $mode = "off (automatique)" } }
Write-Host "     mode d'envoi des reponses : $mode" -ForegroundColor Gray

Write-Host ""
Write-Host "5) Ce qu'il reste a faire" -ForegroundColor Cyan
if ($fail -eq 0) {
  Ok "tout est pret"
  Write-Host ""
  Write-Host "   Depuis un AUTRE numero WhatsApp (pas le 261385350625) :" -ForegroundColor White
  Write-Host "     1. envoyer  Lasa 25000 solika" -ForegroundColor White
  Write-Host "     2. attendre 2 secondes" -ForegroundColor White
  Write-Host "     3. envoyer  Eny" -ForegroundColor White
  Write-Host ""
  Write-Host "   Puis verifier la base :" -ForegroundColor White
  Write-Host "     docker exec assistant-compta-db psql -U compta -d compta -c `"SELECT id, amount, status FROM transactions ORDER BY id DESC LIMIT 3;`"" -ForegroundColor Gray
} else {
  Att "$fail probleme(s) a corriger avant le test reel"
}

Write-Host ""
exit $fail
