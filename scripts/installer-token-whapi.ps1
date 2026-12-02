#Requires -Version 5.1
<#
.SYNOPSIS
  Installe la cle API Whapi dans .env (sans jamais l'afficher).

.DESCRIPTION
  Lit la cle depuis le presse-papiers (ou en saisie masquee si le presse-papiers est vide),
  verifie son format, puis ecrit ou remplace la ligne WHAPI_TOKEN= dans .env.

  Le script teste ensuite la cle aupres de Whapi, arrete l'ancien serveur et le relance
  pour que le mode d'envoi passe de "off" a "live".

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\installer-token-whapi.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$project = Split-Path -Parent $PSScriptRoot
Set-Location $project

function Ok([string]$text) { Write-Host "OK    $text" -ForegroundColor Green }
function Ko([string]$text) { Write-Host "ECHEC $text" -ForegroundColor Red }
function Att([string]$text) { Write-Host "ATT.  $text" -ForegroundColor Yellow }

Write-Host ""
Write-Host "=== Installation de la cle API Whapi ===" -ForegroundColor Cyan
Write-Host "1) Dans le panneau Whapi, clique sur le bouton qui copie la cle API." -ForegroundColor White
Write-Host "2) Reviens ici : le script lit le presse-papiers tout seul." -ForegroundColor White
Write-Host "   (La cle ne sera jamais affichee ni enregistree dans l'historique.)" -ForegroundColor Gray
Write-Host ""

$token = ""
try {
  $clip = Get-Clipboard -Raw -ErrorAction Stop
  if ($clip) { $token = $clip.Trim() }
} catch {
  $token = ""
}

if (-not $token -or $token.Length -lt 20) {
  Write-Host "Le presse-papiers est vide : colle la cle manuellement." -ForegroundColor Yellow
  $secure = Read-Host -AsSecureString -Prompt "Colle la cle API Whapi puis Entree (rien ne s'affiche)"
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  $token = $token.Trim()
}
if ($token.Length -lt 20) {
  Ko "la cle est vide ou trop courte : rien n'a ete modifie"
  exit 1
}
if ($token -match '\s') {
  Ko "la cle contient un espace : copie-la en entier, sans espace"
  exit 1
}
if ($token -match 'ton_token' -or $token -match '<' -or $token -match '>') {
  Ko "ce n'est pas une vraie cle : rien n'a ete modifie"
  exit 1
}

$envFile = Join-Path $project ".env"
if (-not (Test-Path $envFile)) {
  Ko ".env absent : lance d'abord la configuration du projet"
  exit 1
}

$lines = [System.IO.File]::ReadAllLines($envFile)
$found = $false
$output = foreach ($line in $lines) {
  if ($line -match '^\s*WHAPI_TOKEN\s*=') {
    $found = $true
    "WHAPI_TOKEN=$token"
  } else {
    $line
  }
}
if (-not $found) {
  $output = @($output) + "WHAPI_TOKEN=$token"
}

[System.IO.File]::WriteAllLines($envFile, $output, [System.Text.UTF8Encoding]::new($false))

Ok "cle installee dans .env (non affichee, $($token.Length) caracteres)"
Write-Host "     .env est ignore par git : la cle ne partira jamais sur GitHub." -ForegroundColor Gray

Write-Host ""
Write-Host "=== Test de la cle aupres de Whapi ===" -ForegroundColor Cyan
$statusFile = Join-Path $env:TEMP ("whapi-verif-" + [guid]::NewGuid().ToString("N") + ".json")
$code = & curl.exe -s -o $statusFile -w "%{http_code}" -X GET "https://gate.whapi.cloud/settings" -H "Authorization: Bearer $token" -H "Accept: application/json"
$body = ""
if (Test-Path $statusFile) { $body = (Get-Content $statusFile -Raw) ; Remove-Item $statusFile -Force }
if ($code -eq "200") {
  Ok "la cle est acceptee par Whapi (HTTP 200)"
} elseif ($code -eq "401") {
  Ko "Whapi refuse la cle (HTTP 401) : recopie la cle API du canal, sans espace"
  exit 1
} else {
  Att "Whapi a repondu HTTP $code : la cle est enregistree, on verifiera avec un vrai message"
  if ($body) { Write-Host "     $($body.Substring(0, [Math]::Min(200, $body.Length)))" -ForegroundColor Gray }
}

Write-Host ""
Write-Host "=== Redemarrage du serveur (pour charger la cle) ===" -ForegroundColor Cyan
$listen = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($listen) {
  $pids = $listen.OwningProcess | Select-Object -Unique
  foreach ($procId in $pids) {
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
  }
  $libre = $false
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 300
    if (-not (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) { $libre = $true; break }
  }
  if (-not $libre) {
    Att "le port 3000 est encore occupe : relance le serveur avec demarrer-serveur.cmd"
    exit 0
  }
  Write-Host "     ancien serveur arrete" -ForegroundColor Gray
}

$logsDir = Join-Path $project "logs"
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$out = Join-Path $logsDir "serveur.log"
$err = Join-Path $logsDir "serveur.err.log"
$cmd = Join-Path $project "demarrer-serveur.cmd"
Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "`"$cmd`"" -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden | Out-Null

$ready = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 700
  $code = & curl.exe -s -o NUL -w "%{http_code}" "http://127.0.0.1:3000/health"
  if ($code -eq "200") { $ready = $true; break }
}
if ($ready) {
  Ok "serveur relance, http://127.0.0.1:3000/health = 200"
} else {
  Att "le serveur ne repond pas encore : double-clique sur demarrer-serveur.cmd"
  exit 0
}

Start-Sleep -Seconds 1
$modeLine = Select-String -Path $out -Pattern '"msg":"envoi des reponses WhatsApp"' | Select-Object -Last 1
if ($modeLine) {
  Write-Host "     $($modeLine.Line)" -ForegroundColor Gray
  if ($modeLine.Line -match '"mode":"live"') {
    Ok "le bot est maintenant en mode LIVE : il repondra vraiment dans WhatsApp"
  } else {
    Att "le mode affiche n'est pas live : regarde la ligne ci-dessus"
  }
}
