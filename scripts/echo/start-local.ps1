# Run from a checkout beside the local ASR and training directories.
param(
  [ValidateRange(1025,65535)][int]$Port = 49583,
  [string]$Python = "$PSScriptRoot/../../../echo-training-r1/venv/Scripts/python.exe",
  [string]$Asr = "$PSScriptRoot/../../../Echo-ASR",
  [string]$R4 = "$PSScriptRoot/../../../echo-training-r4/pro-trained"
)
$ErrorActionPreference = 'Stop'
$paths = @($Python, $Asr, $R4) | ForEach-Object { (Resolve-Path -LiteralPath $_).Path }
Push-Location "$PSScriptRoot/../.."
$oldPort, $oldOffline, $oldUtf = $env:PUBLIC_ECHO_PORT, $env:HF_HUB_OFFLINE, $env:PYTHONUTF8
try {
  $env:PUBLIC_ECHO_PORT = "$Port"
  $env:HF_HUB_OFFLINE = '1'
  $env:PYTHONUTF8 = '1'
  & $paths[0] -B scripts/echo/preview.py --asr $paths[1] --r4 $paths[2]
  if ($LASTEXITCODE) { throw "Local preview failed ($LASTEXITCODE)" }
} finally {
  $env:PUBLIC_ECHO_PORT = $oldPort
  $env:HF_HUB_OFFLINE = $oldOffline
  $env:PYTHONUTF8 = $oldUtf
  Pop-Location
}
