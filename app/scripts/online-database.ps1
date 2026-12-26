# Copies Control's data from this PC to your Supabase database and makes the settings for Render.
# The data on this PC is only read. The password stays hidden and is not saved.
# With -Address, only the password is asked for. Pressing Enter on its own stops.
param([string]$Address)
$ErrorActionPreference = 'Stop'
$app = Split-Path $PSScriptRoot -Parent
$certificate = Join-Path $app 'db\supabase-ca.crt'

if (-not (Test-Path $certificate)) {
    $found = Get-ChildItem (Join-Path $env:USERPROFILE 'Downloads') -Filter 'prod-ca-*.crt' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $found) {
        Write-Host 'First download the certificate: in Supabase, open Database, Settings, SSL Configuration, Download Certificate. Then run this again.' -ForegroundColor Yellow
        exit 1
    }
    if ((Get-Content $found.FullName -Raw) -notmatch '-----BEGIN CERTIFICATE-----') { Write-Host 'That certificate file looks damaged. Download it again.' -ForegroundColor Yellow; exit 1 }
    Copy-Item $found.FullName $certificate
    Write-Host 'Found the certificate in Downloads.'
}

Write-Host 'This copies your Control data to Supabase. The data on this PC stays as it is.'
if (-not $Address) { $Address = Read-Host 'Paste the Session pooler address' }

# A small window with dots, so it is clear when something has been pasted.
function Read-Password([string]$note) {
    $form = New-Object Windows.Forms.Form -Property @{ Text = 'Control: copy to Supabase'; ClientSize = '440,170'; StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; MinimizeBox = $false; TopMost = $true; Font = (New-Object Drawing.Font 'Segoe UI', 10) }
    $label = New-Object Windows.Forms.Label -Property @{ Text = $note; Location = '16,14'; Size = '408,46' }
    $box = New-Object Windows.Forms.TextBox -Property @{ UseSystemPasswordChar = $true; Location = '16,66'; Width = 408 }
    $go = New-Object Windows.Forms.Button -Property @{ Text = 'Start the copy'; Location = '16,112'; Size = '150,38'; DialogResult = 'OK'; Enabled = $false }
    $no = New-Object Windows.Forms.Button -Property @{ Text = 'Cancel'; Location = '178,112'; Size = '100,38'; DialogResult = 'Cancel' }
    $box.Add_TextChanged({ $go.Enabled = $box.Text.Trim().Length -gt 0 }.GetNewClosure())
    $form.Controls.AddRange(@($label, $box, $go, $no)); $form.AcceptButton = $go; $form.CancelButton = $no; $form.ActiveControl = $box
    try { if ($form.ShowDialog() -eq 'OK') { return $box.Text.Trim() } } finally { $form.Dispose() }
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$note = 'Paste your Supabase database password. You will see dots.'
$env:ONLINE_ADDRESS = $Address.Trim()
Push-Location $app
try {
    do {
        Write-Host 'Waiting for your password in the small window...'
        $env:ONLINE_PASSWORD = Read-Password $note
        if (-not $env:ONLINE_PASSWORD) { Write-Host 'Stopped. Nothing was changed.'; exit 0 }
        & node --env-file=.env.local --import tsx scripts/online-database.ts
        $code = $LASTEXITCODE
        $note = 'Supabase refused that password. If you just reset it, wait a minute, then paste it again.'
    } while ($code -eq 2)
}
finally { Pop-Location; Remove-Item Env:ONLINE_ADDRESS, Env:ONLINE_PASSWORD -ErrorAction SilentlyContinue }
exit $code
