# Sets a new password for the local "postgres" login (PostgreSQL 16) when the old one is lost.
# It turns off the password check for that login, from this PC only, while you choose a new one,
# then puts the original sign-in rules back. Run as administrator. No password is saved here.
$ErrorActionPreference = 'Stop'
$bin     = 'C:\Program Files\PostgreSQL\16\bin'
$data    = 'C:\Program Files\PostgreSQL\16\data'
$service = 'postgresql-x64-16'
$port    = 5432
$psql    = Join-Path $bin 'psql.exe'
$hba     = Join-Path $data 'pg_hba.conf'
$backup  = Join-Path $data 'pg_hba.conf.before-reset'
$marker  = '# TEMPORARY-PASSWORD-RESET'

# Saved passwords must not hide the result of the checks below.
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
$env:PGPASSFILE = Join-Path $env:TEMP 'no-such-pgpass-file'

function Restart-Database {
    Restart-Service -Name $service -Force
    foreach ($i in 1..30) {
        & (Join-Path $bin 'pg_isready.exe') -q -h localhost -p $port
        if ($LASTEXITCODE -eq 0) { return }
        Start-Sleep -Seconds 1
    }
    throw 'PostgreSQL did not start again within 30 seconds.'
}

# True when the postgres login gets in without any password.
function Test-OpenDoor([string]$address) {
    $ErrorActionPreference = 'Continue'
    & $psql -X -w -U postgres -h $address -p $port -d postgres -c 'select 1' 2>$null | Out-Null
    return ($LASTEXITCODE -eq 0)
}

function Restore-Rules {
    [IO.File]::WriteAllBytes($hba, [IO.File]::ReadAllBytes($backup))
    Restart-Database
}

$changed = $false
$ok = $false
try {
    $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $admin) { throw 'This needs administrator rights. Nothing was changed.' }
    foreach ($path in $psql, $hba) { if (-not (Test-Path -LiteralPath $path)) { throw "Not found: $path. Nothing was changed." } }

    # An earlier run was closed halfway: put its original rules back before starting.
    if ([IO.File]::ReadAllText($hba).Contains($marker)) {
        if (-not (Test-Path -LiteralPath $backup)) { throw 'The rules file still has temporary lines, but its backup is missing.' }
        Write-Host 'An earlier reset did not finish. Restoring the original rules first...'
        Restore-Rules
    }

    $original = [IO.File]::ReadAllBytes($hba)
    [IO.File]::WriteAllBytes($backup, $original)
    Write-Host 'Original sign-in rules backed up.'

    $rules = "$marker`r`nhost all postgres 127.0.0.1/32 trust`r`nhost all postgres ::1/128 trust`r`n"
    $changed = $true
    [IO.File]::WriteAllBytes($hba, [byte[]]([Text.Encoding]::ASCII.GetBytes($rules) + $original))
    Restart-Database

    Write-Host ''
    Write-Host 'Type a NEW password for postgres, twice. Nothing shows while you type.' -ForegroundColor Cyan
    Write-Host 'Letters and numbers only. Do not close this window until it says finished.'
    foreach ($try in 1..3) {
        & $psql -X -w -U postgres -h localhost -p $port -d postgres -c '\password postgres'
        if ($LASTEXITCODE -eq 0) { $ok = $true; break }
        Write-Host 'That did not work. Try again.' -ForegroundColor Yellow
    }
}
catch { Write-Host "Problem: $($_.Exception.Message)" -ForegroundColor Red }
finally {
    if ($changed) {
        try {
            Restore-Rules
            if ((Test-OpenDoor '127.0.0.1') -or (Test-OpenDoor '::1')) { throw 'PostgreSQL still lets postgres in without a password.' }
            Write-Host 'Original rules are back. A password is required again.' -ForegroundColor Green
        }
        catch {
            $ok = $false
            Write-Host "IMPORTANT: $($_.Exception.Message)" -ForegroundColor Red
            Write-Host "The sign-in rules need attention. Backup: $backup" -ForegroundColor Red
        }
    }
}

if ($ok) {
    Write-Host ''
    Write-Host 'Last check: type the new password once more.' -ForegroundColor Cyan
    & $psql -X -W -U postgres -h localhost -p $port -d postgres -c "select 'password works' as result"
    if ($LASTEXITCODE -eq 0) { Write-Host 'Finished: your new postgres password works.' -ForegroundColor Green }
    else { Write-Host 'The password was changed, but this one did not match. Run the reset again.' -ForegroundColor Yellow }
}
else { Write-Host 'The password was not confirmed as reset.' -ForegroundColor Yellow }
Read-Host 'Press Enter to close'
