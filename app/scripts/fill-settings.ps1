# Asks for the three missing values, saves them in .env.local on this PC, then tests them.
# Passwords stay hidden while you type. Press Enter on its own to keep what is already saved.
$ErrorActionPreference = 'Stop'
$file = Join-Path (Split-Path $PSScriptRoot -Parent) '.env.local'
$lines = [IO.File]::ReadAllLines($file)

function Read-Hidden([string]$question) {
    $secure = Read-Host $question -AsSecureString
    return (New-Object Net.NetworkCredential('', $secure)).Password
}
function Set-Setting([string]$name, [string]$value) {
    for ($i = 0; $i -lt $script:lines.Count; $i++) {
        if ($script:lines[$i].StartsWith("$name=")) { $script:lines[$i] = "$name=$value"; return }
    }
    $script:lines += "$name=$value"
}

$owner = Read-Hidden '1 of 3. control_owner password (hidden)'
if ($owner) { Set-Setting 'DATABASE_URL_OWNER' ('postgres://control_owner:' + [uri]::EscapeDataString($owner) + '@localhost:5432/control_test') }
$app = Read-Hidden '2 of 3. control_app password (hidden)'
if ($app) { Set-Setting 'DATABASE_URL_APP' ('postgres://control_app:' + [uri]::EscapeDataString($app) + '@localhost:5432/control_test') }

while ($true) {
    $key = (Read-Host '3 of 3. Supabase Publishable key (starts with sb_publishable_ or eyJ)').Trim()
    if (-not $key) { break }
    if ($key -match '^(sb_publishable_|eyJ)\S+$') { Set-Setting 'NEXT_PUBLIC_SUPABASE_ANON_KEY' $key; break }
    Write-Host 'That is not the Publishable key. Copy it from Project Settings > API Keys, or press Enter to skip.' -ForegroundColor Yellow
}

[IO.File]::WriteAllLines($file, $lines, (New-Object Text.UTF8Encoding($false)))
Write-Host ''
Write-Host 'Saved. Testing...' -ForegroundColor Green
& node (Join-Path $PSScriptRoot 'check-settings.mjs')
