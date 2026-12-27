# Existing training checkouts can still supply their own model directories.
param(
  [ValidateRange(1025,65535)][int]$Port = 49583,
  [string]$Python = "$PSScriptRoot/../../../echo-training-r1/venv/Scripts/python.exe",
  [string]$Asr = "$PSScriptRoot/../../../Echo-ASR",
  [string]$R4 = "$PSScriptRoot/../../../echo-training-r4/pro-trained"
)
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot/../.."
$oldPort, $oldOffline, $oldUtf = $env:PUBLIC_ECHO_PORT, $env:HF_HUB_OFFLINE, $env:PYTHONUTF8
try {
  $env:PUBLIC_ECHO_PORT = "$Port"
  if (-not ($PSBoundParameters.Keys | Where-Object { $_ -in 'Python','Asr','R4' }) -and
      (-not (Test-Path -LiteralPath $Python) -or -not (Test-Path -LiteralPath $Asr) -or -not (Test-Path -LiteralPath $R4))) {
    python -B scripts/echo/voice_setup.py start
    if ($LASTEXITCODE) { throw 'Voice preview failed. Run npm run echo:setup first.' }
    return
  }
  $paths = @($Python, $Asr, $R4) | ForEach-Object { (Resolve-Path -LiteralPath $_).Path }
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
