$ErrorActionPreference = 'Stop'

$clip = Get-Clipboard -Raw
if (-not $clip) {
  Write-Host 'Clipboard is empty.'
  exit 1
}

Write-Host "length=$($clip.Length)"

$lines = $clip -split "`r?`n"
Write-Host "lines=$($lines.Count)"
Write-Host "line_lengths=$(($lines | ForEach-Object { $_.Length }) -join ',')"

$bad = @()
for ($i = 0; $i -lt $clip.Length; $i++) {
  $ch = [string]$clip[$i]
  if ($ch -notmatch '[A-Za-z0-9._-]') {
    $bad += [pscustomobject]@{ Position = $i; Code = [int][char]$clip[$i] }
  }
}

Write-Host "unexpected_chars=$($bad.Count)"
$bad | Select-Object -First 25 | ForEach-Object {
  Write-Host "  pos=$($_.Position) code=$($_.Code)"
}

$candidates = [regex]::Matches($clip, '[A-Za-z0-9._-]{20,}')
Write-Host "candidates=$($candidates.Count)"
foreach ($match in $candidates) {
  Write-Host "  candidate_length=$($match.Length) start=$($match.Index)"
}
