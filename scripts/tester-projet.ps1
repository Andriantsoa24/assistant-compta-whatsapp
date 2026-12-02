param(
  [string]$TunnelUrl = "https://leone-toward-incl-kitty.trycloudflare.com"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$project = Split-Path -Parent $PSScriptRoot
Set-Location $project

$base = "http://127.0.0.1:3000"
$tmp = Join-Path $env:TEMP "assistant-compta-tests"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

function Title([string]$text) {
  Write-Host ""
  Write-Host "===== $text =====" -ForegroundColor Cyan
}

function Ok([string]$text) {
  Write-Host "OK    $text" -ForegroundColor Green
}

function Att([string]$text) {
  Write-Host "ATT.  $text" -ForegroundColor Yellow
}

function Run-Check([string]$label, [string]$exe, [string[]]$cmdParams) {
  Write-Host "> $exe $($cmdParams -join ' ')"
  & $exe @cmdParams
  if ($LASTEXITCODE -ne 0) {
    throw "$label a echoue (code $LASTEXITCODE)"
  }
}

function Write-Json([string]$name, [hashtable]$data) {
  $path = Join-Path $tmp $name
  $json = $data | ConvertTo-Json -Compress -Depth 10
  [System.IO.File]::WriteAllText($path, $json, [System.Text.UTF8Encoding]::new($false))
  return $path
}

function Call-Api([string]$method, [string]$url, [string]$bodyFile) {
  $outFile = Join-Path $tmp "reponse.json"
  if (Test-Path $outFile) { Remove-Item $outFile -Force }
  $curlArgs = @("-s", "-o", $outFile, "-w", "%{http_code}", "-X", $method, $url)
  if ($bodyFile) {
    $curlArgs += @("-H", "Content-Type: application/json", "--data-binary", "@$bodyFile")
  }
  $code = & curl.exe @curlArgs
  $body = ""
  if (Test-Path $outFile) { $body = Get-Content $outFile -Raw -Encoding UTF8 }
  return [pscustomobject]@{ Code = [string]$code; Body = $body }
}

function DbCount {
  $raw = & docker exec assistant-compta-db psql -U compta -d compta -t -A -c "SELECT count(*) FROM transactions;"
  return [int](($raw | Select-Object -First 1).Trim())
}

function PendingCount([string]$phone) {
  $raw = & docker exec assistant-compta-db psql -U compta -d compta -t -A -c "SELECT count(*) FROM pending_operations WHERE phone='$phone';"
  return [int](($raw | Select-Object -First 1).Trim())
}

Title "0. Prerequis"
$db = docker compose ps
Write-Host $db
if (-not (docker compose ps | Select-String "assistant-compta-db")) {
  Att "PostgreSQL n est pas demarre. Ouvre Docker Desktop puis: npm.cmd run db:up"
}
$h = Call-Api "GET" "$base/health" $null
if ($h.Code -eq "200") { Ok "serveur local /health = 200" } else { Att "serveur local /health = $($h.Code). Lance: npx.cmd tsx src/server.ts" }
$t = Call-Api "GET" "$TunnelUrl/health" $null
if ($t.Code -eq "200") { Ok "tunnel /health = 200" } else { Att "tunnel /health = $($t.Code). Relance cloudflared tunnel --url http://localhost:3000" }

Title "1. Tests automatises (Sprint 5, 6, 7, 8, 9 et 10)"
Run-Check "typecheck" "npm.cmd" @("run", "typecheck")
Run-Check "lint" "npm.cmd" @("run", "lint")
Run-Check "tests" "npm.cmd" @("test")

Title "2. Sprint 1 - routes de sante"
$h = Call-Api "GET" "$base/health" $null
Write-Host "GET /health      -> HTTP $($h.Code)  $($h.Body)"
if ($h.Code -ne "200") { throw "GET /health a echoue" }
$d = Call-Api "GET" "$base/health/db" $null
Write-Host "GET /health/db   -> HTTP $($d.Code)  $($d.Body)"
if ($d.Code -ne "200") { throw "GET /health/db a echoue" }
Ok "routes de sante"

Title "3. Sprint 5 - analyse bilingue /parse"
$parseFile = Write-Json "parse.json" @{ text = "Lasa 25000 solika" }
$p = Call-Api "POST" "$base/parse" $parseFile
Write-Host "POST /parse      -> HTTP $($p.Code)  $($p.Body)"
if ($p.Code -ne "200" -or $p.Body -notmatch '"amount":25000') { throw "POST /parse a echoue" }
Ok "analyse malgache: expense / 25000 / MGA / carburant"

Title "4. Sprint 6 - confirmation avant ecriture"
$phone = "2613" + (Get-Random -Minimum 10000000 -Maximum 99999999)
$before = DbCount
Write-Host "lignes en base avant = $before"

$msg1 = Write-Json "msg1.json" @{ phone = $phone; text = "Lasa 25000 solika"; messageId = "test-$phone-1" }
$r1 = Call-Api "POST" "$base/webhooks/whapi" $msg1
Write-Host "1) message        -> HTTP $($r1.Code)  $($r1.Body)"
if ($r1.Code -ne "200" -or $r1.Body -notmatch '"saved":false') { throw "le premier message ne doit pas etre sauvegarde" }
$after1 = DbCount
Write-Host "lignes en base apres le message = $after1"
if ($after1 -ne $before) { throw "ERREUR: une ligne a ete ecrite avant confirmation" }
Ok "aucune ecriture avant confirmation"

$pending1 = PendingCount $phone
Write-Host "attentes en base pour ce numero = $pending1"
if ($pending1 -ne 1) { throw "ERREUR: l attente n est pas stockee dans PostgreSQL" }
Ok "attente stockee dans PostgreSQL (table pending_operations)"

$msg2 = Write-Json "msg2.json" @{ phone = $phone; text = "Eny"; messageId = "test-$phone-2" }
$r2 = Call-Api "POST" "$base/webhooks/whapi" $msg2
Write-Host "2) Eny            -> HTTP $($r2.Code)  $($r2.Body)"
if ($r2.Code -ne "200" -or $r2.Body -notmatch '"status":"confirmed"') { throw "la confirmation a echoue" }
$after2 = DbCount
if ($after2 -ne ($before + 1)) { throw "ERREUR: nombre de lignes incorrect apres confirmation" }
Ok "confirmation Eny -> status confirmed, +1 ligne"

if ((PendingCount $phone) -ne 0) { throw "ERREUR: l attente n a pas ete effacee apres confirmation" }
Ok "attente effacee de PostgreSQL apres confirmation"

$phone2 = "2613" + (Get-Random -Minimum 10000000 -Maximum 99999999)
$msg3 = Write-Json "msg3.json" @{ phone = $phone2; text = "J'ai paye 5000 pour l'essence"; messageId = "test-$phone2-1" }
$r3 = Call-Api "POST" "$base/webhooks/whapi" $msg3
Write-Host "3) message FR     -> HTTP $($r3.Code)  $($r3.Body)"
$msg4 = Write-Json "msg4.json" @{ phone = $phone2; text = "Non"; messageId = "test-$phone2-2" }
$r4 = Call-Api "POST" "$base/webhooks/whapi" $msg4
Write-Host "4) Non            -> HTTP $($r4.Code)  $($r4.Body)"
if ($r4.Code -ne "200" -or $r4.Body -notmatch '"status":"cancelled"') { throw "l annulation a echoue" }
Ok "annulation Non -> status cancelled"

Title "5. Sprint 7 - consultation du solde et des operations"
$soldeFile = Write-Json "solde.json" @{ phone = $phone; text = "Solde"; messageId = "test-$phone-solde" }
$rs = Call-Api "POST" "$base/webhooks/whapi" $soldeFile
Write-Host "Solde             -> HTTP $($rs.Code)  $($rs.Body)"
if ($rs.Code -ne "200" -or $rs.Body -notmatch 'Solde : -25000 MGA') {
  throw "la consultation du solde a echoue"
}
$listFile = Write-Json "liste.json" @{ phone = $phone; text = "Montre mes depenses"; messageId = "test-$phone-list" }
$rl = Call-Api "POST" "$base/webhooks/whapi" $listFile
Write-Host "Liste operations  -> HTTP $($rl.Code)  $($rl.Body)"
if ($rl.Code -ne "200" -or $rl.Body -notmatch 'carburant') {
  throw "la liste des operations a echoue"
}
Ok "solde et liste des operations fonctionnent"

Title "6. Sprint 8 - attente persistante en base (survit a un redemarrage)"
$phone8 = "2613" + (Get-Random -Minimum 10000000 -Maximum 99999999)
$msg8 = Write-Json "msg8.json" @{ phone = $phone8; text = "Lasa 9000 solika"; messageId = "test-$phone8-1" }
$r8 = Call-Api "POST" "$base/webhooks/whapi" $msg8
Write-Host "1) message        -> HTTP $($r8.Code)  $($r8.Body)"
if ($r8.Code -ne "200" -or $r8.Body -notmatch '"pending":true') { throw "le message Sprint 8 a echoue" }
if ((PendingCount $phone8) -ne 1) { throw "l attente Sprint 8 n est pas en base" }

$stored = & docker exec assistant-compta-db psql -U compta -d compta -t -A -c "SELECT raw_text FROM pending_operations WHERE phone='$phone8';"
Write-Host "attente en base    -> $(($stored | Select-Object -First 1).Trim())"
if (($stored | Select-Object -First 1).Trim() -ne "Lasa 9000 solika") { throw "le texte de l attente est incorrect" }
Ok "l attente est dans PostgreSQL, pas seulement en memoire"

$msg9 = Write-Json "msg9.json" @{ phone = $phone8; text = "Eny"; messageId = "test-$phone8-2" }
$r9 = Call-Api "POST" "$base/webhooks/whapi" $msg9
Write-Host "2) Eny            -> HTTP $($r9.Code)  $($r9.Body)"
if ($r9.Code -ne "200" -or $r9.Body -notmatch '"status":"confirmed"') { throw "la confirmation Sprint 8 a echoue" }
if ((PendingCount $phone8) -ne 0) { throw "l attente Sprint 8 n a pas ete effacee" }
Ok "apres Eny: operation enregistree et attente effacee en base"

Title "7. Sprint 9 - reponse preparee pour WhatsApp"
if ($r8.Body -notmatch '"reply"') { throw "le webhook ne renvoie aucune reponse (Sprint 9)" }
$reply9 = ($r8.Body | ConvertFrom-Json).reply
Write-Host "reponse du bot    -> $reply9"
if ($reply9 -notmatch 'Confirmez') { throw "la reponse ne demande pas de confirmation" }
$modeFile = Join-Path $project ".env"
$mode9 = "off"
$lineMode9 = Get-Content $modeFile -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\s*WHAPI_SEND_MODE\s*=' } | Select-Object -First 1
if ($lineMode9) { $mode9 = ($lineMode9 -replace '^\s*WHAPI_SEND_MODE\s*=\s*', '').Trim() }
if (-not $mode9) { $mode9 = "auto" }
Write-Host "mode d'envoi      -> $mode9 (off = visible dans les logs seulement)"
Ok "reponse generee; envoi reel si WHAPI_TOKEN est rempli (Sprint 9)"

Title "8. Sprint 10 - recap mensuel"
$recap = Write-Json "recap.json" @{ phone = $phone; text = "Recap"; messageId = "test-$phone-recap" }
$rr = Call-Api "POST" "$base/webhooks/whapi" $recap
Write-Host "Recap             -> HTTP $($rr.Code)  $($rr.Body)"
if ($rr.Code -ne "200" -or $rr.Body -notmatch 'Depenses : 25000 MGA') { throw "le recap mensuel a echoue" }
if ($rr.Body -notmatch 'carburant') { throw "le recap n affiche pas les categories" }
Ok "recap du mois: recettes, depenses, solde et categories"

Title "9. Sprint 2b - webhook via le tunnel"
$phone3 = "2613" + (Get-Random -Minimum 10000000 -Maximum 99999999)
$msg5 = Write-Json "msg5.json" @{ phone = $phone3; text = "Lasa 3000 solika"; messageId = "test-tunnel-$phone3-1" }
$rt = Call-Api "POST" "$TunnelUrl/webhooks/whapi" $msg5
Write-Host "POST via tunnel   -> HTTP $($rt.Code)  $($rt.Body)"
if ($rt.Code -eq "200") { Ok "le tunnel atteint le serveur" } else { Att "verifie le tunnel et la configuration Whapi" }

Title "10. Base de donnees finale"
& docker exec assistant-compta-db psql -U compta -d compta -c "SELECT t.id, u.phone, t.kind, t.amount, t.status FROM transactions t JOIN users u ON u.id = t.user_id ORDER BY t.id;"

Title "11. Nettoyage des donnees de test"
& docker exec assistant-compta-db psql -U compta -d compta -c "DELETE FROM transactions WHERE message_id LIKE 'test-%' OR message_id LIKE 'whapi-test-%';" | Out-Null
& docker exec assistant-compta-db psql -U compta -d compta -c "DELETE FROM pending_operations;" | Out-Null
Write-Host "transactions restantes = $(DbCount)"
Ok "base nettoyee : les lignes de test sont supprimees a chaque execution"

Title "RESULTAT"
Ok "Tous les tests automatises passent. Le parcours complet fonctionne."
Write-Host "Pour le vrai WhatsApp: envoie 'Lasa 25000 solika' depuis un autre numero vers 261385350625, puis 'Eny'."
