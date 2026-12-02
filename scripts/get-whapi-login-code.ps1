#Requires -Version 5.1
<#
.SYNOPSIS
  Demande a Whapi un code d'appairage (OTP) pour connecter un numero SANS QR code.

.DESCRIPTION
  Utilise l'endpoint officiel : GET https://gate.whapi.cloud/users/login/{PhoneNumber}
  Le code renvoye (ex: 123-456) se saisit sur le telephone :
    WhatsApp -> Appareils connectes -> Connecter un appareil
             -> "Connecter avec un numero de telephone" -> saisir le code

  Le token Whapi n'est JAMAIS affiche. Il est lu depuis :
    1) la variable d'environnement WHAPI_TOKEN si elle existe,
    2) sinon le presse-papiers (copie la cle API du canal dans le panel Whapi).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\get-whapi-login-code.ps1
#>
[CmdletBinding()]
param(
  [string]$Phone = "261385350625",
  [string]$ApiBase = "https://gate.whapi.cloud"
)

$ErrorActionPreference = "Stop"

function Get-WhapiToken {
  if ($env:WHAPI_TOKEN -and $env:WHAPI_TOKEN.Trim().Length -ge 20) {
    return $env:WHAPI_TOKEN.Trim()
  }
  $raw = (Get-Clipboard -Raw -ErrorAction SilentlyContinue)
  if (-not $raw) { return $null }
  $t = $raw.Trim()
  if ($t.Length -lt 20) { return $null }
  if ($t -match '\s') { return $null }
  if ($t -match '^(https?://|file:|C:\\)') { return $null }
  if ($t -match '[\\/]') { return $null }
  if ($t -notmatch '^[A-Za-z0-9._\-]+$') { return $null }
  return $t
}

$token = Get-WhapiToken
if (-not $token) {
  Write-Host "ECHEC : aucune cle API Whapi valide dans le presse-papiers." -ForegroundColor Red
  Write-Host "Copie UNIQUEMENT la cle API du canal dans panel.whapi.cloud, puis relance ce script."
  exit 1
}

$digits = ($Phone -replace '[^\d]', '')
if ($digits.Length -lt 7) {
  Write-Host "ECHEC : numero invalide ($Phone). Format attendu : 261385350625" -ForegroundColor Red
  exit 1
}

$uri = "$ApiBase/users/login/$digits"
Write-Host "Demande du code d'appairage pour $digits ..." -ForegroundColor Cyan

try {
  $resp = Invoke-RestMethod -Method GET -Uri $uri -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 30
} catch {
  $status = $null
  if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
  $body = ""
  try {
    $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
    $body = $reader.ReadToEnd()
  } catch { }

  Write-Host "ECHEC HTTP $status" -ForegroundColor Red
  if ($body) { Write-Host $body }
  switch ($status) {
    401 { Write-Host "=> La cle API est refusee. Recopie-la depuis la page du canal." -ForegroundColor Yellow }
    403 { Write-Host "=> Acces refuse (essai expire ?). Passe le canal en Sandbox dans le panel." -ForegroundColor Yellow }
    406 { Write-Host "=> Ce canal n'accepte pas la connexion par numero (type mobile)." -ForegroundColor Yellow }
    409 { Write-Host "=> BRAVO : le canal est DEJA connecte. Pas besoin de QR ni de code." -ForegroundColor Green }
    422 { Write-Host "=> Whapi n'a pas pu generer le code. Reessaie dans 1 minute." -ForegroundColor Yellow }
    default { Write-Host "=> Verifie le statut du canal dans panel.whapi.cloud." -ForegroundColor Yellow }
  }
  exit 1
}

if ($resp.code) {
  Write-Host ""
  Write-Host "=====================================================" -ForegroundColor Green
  Write-Host "  CODE D'APPAIRAGE : $($resp.code)" -ForegroundColor Green
  Write-Host "=====================================================" -ForegroundColor Green
  Write-Host ""
  Write-Host "Sur le telephone du numero $digits :" -ForegroundColor Cyan
  Write-Host "  1. WhatsApp -> Menu/Reglages -> Appareils connectes"
  Write-Host "  2. Connecter un appareil"
  Write-Host "  3. Choisir 'Connecter avec un numero de telephone' (au lieu du QR)"
  Write-Host "  4. Saisir le code ci-dessus (il expire vite : fais-le tout de suite)"
  Write-Host ""
} else {
  Write-Host "Reponse inattendue de Whapi :" -ForegroundColor Yellow
  $resp | ConvertTo-Json -Depth 5
  exit 1
}
