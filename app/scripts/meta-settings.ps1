# Saves your Meta app's three settings in .env.local on this PC, then tests them with Meta.
# The app secret stays hidden while you type or paste. Press Enter on its own to keep what is already saved.
$ErrorActionPreference = 'Stop'
$file = Join-Path (Split-Path $PSScriptRoot -Parent) '.env.local'
$lines = [IO.File]::ReadAllLines($file)

function Set-Setting([string]$name, [string]$value) {
    for ($i = 0; $i -lt $script:lines.Count; $i++) {
        if ($script:lines[$i].StartsWith("$name=")) { $script:lines[$i] = "$name=$value"; return }
    }
    $script:lines += "$name=$value"
}
function Read-Setting([string]$question, [string]$pattern, [string]$hint, [bool]$hidden) {
    while ($true) {
        if ($hidden) { $value = (New-Object Net.NetworkCredential('', (Read-Host $question -AsSecureString))).Password.Trim() }
        else { $value = (Read-Host $question).Trim() }
        if (-not $value -or $value -match $pattern) { return $value }
        Write-Host $hint -ForegroundColor Yellow
    }
}

$id = Read-Setting '1 of 3. App ID' '^\d{5,30}$' 'The App ID is a long number, shown at the top of your Meta app page.' $false
if ($id) { Set-Setting 'META_APP_ID' $id }
$secret = Read-Setting '2 of 3. App secret (hidden)' '^[0-9a-fA-F]{32}$' 'The app secret has 32 letters and numbers. Find it under App settings, Basic, Show.' $true
if ($secret) { Set-Setting 'META_APP_SECRET' $secret }
$config = Read-Setting '3 of 3. Configuration ID' '^\d{5,30}$' 'The Configuration ID is a long number, under Facebook Login for Business, Configurations.' $false
if ($config) { Set-Setting 'META_LOGIN_CONFIG_ID' $config }

# The key that locks the stored Meta login. Made once on this PC and never shown.
if (-not ($lines | Where-Object { $_ -match '^TOKEN_ENCRYPTION_KEY=.+' })) {
    $bytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $random.GetBytes($bytes); $random.Dispose()
    Set-Setting 'TOKEN_ENCRYPTION_KEY' ([Convert]::ToBase64String($bytes))
}

[IO.File]::WriteAllLines($file, $lines, (New-Object Text.UTF8Encoding($false)))
Write-Host ''
Write-Host 'Saved. Testing with Meta...' -ForegroundColor Green
& node (Join-Path $PSScriptRoot 'check-meta.mjs')
