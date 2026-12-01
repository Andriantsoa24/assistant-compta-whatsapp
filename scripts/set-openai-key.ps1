$ErrorActionPreference = 'Stop'

$envPath = Join-Path (Split-Path -Parent $PSScriptRoot) '.env'

# La cle est lue dans le presse-papiers : elle n'apparait jamais dans le chat ni a l'ecran.
$key = ''
try {
  $clip = Get-Clipboard -Raw -ErrorAction Stop
  if ($clip) {
    $key = $clip.Trim()
  }
} catch {
  $key = ''
}

if ($key -notmatch '^sk-[A-Za-z0-9_-]{20,}$') {
  Write-Host "Cle OpenAI introuvable dans le presse-papiers." -ForegroundColor Red
  Write-Host "Copie UNIQUEMENT ta cle (elle commence par sk-) puis relance ce script."
  exit 1
}

if (-not (Test-Path $envPath)) {
  Write-Host "Fichier .env introuvable : $envPath" -ForegroundColor Red
  exit 1
}

$lines = Get-Content $envPath
$newLines = @()
$hasKey = $false
$hasProvider = $false

foreach ($line in $lines) {
  if ($line -match '^OPENAI_API_KEY=') {
    $newLines += "OPENAI_API_KEY=$key"
    $hasKey = $true
  } elseif ($line -match '^LLM_PROVIDER=') {
    $newLines += 'LLM_PROVIDER=openai'
    $hasProvider = $true
  } else {
    $newLines += $line
  }
}

if (-not $hasKey) {
  $newLines += "OPENAI_API_KEY=$key"
}
if (-not $hasProvider) {
  $newLines += 'LLM_PROVIDER=openai'
}

# UTF-8 sans BOM : obligatoire sous Windows PowerShell 5.1.
[System.IO.File]::WriteAllLines($envPath, $newLines, [System.Text.UTF8Encoding]::new($false))

Write-Host 'OK : cle enregistree dans .env et LLM_PROVIDER=openai.' -ForegroundColor Green
Write-Host 'Relance le serveur pour utiliser gpt-4o-mini.'
Write-Host "Pour revenir au simulateur : remplace LLM_PROVIDER=openai par LLM_PROVIDER=mock dans .env."
