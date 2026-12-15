# Install the menu-only OniExtract2024 build for the DLCs already using Lila.OniMcp.
$ErrorActionPreference = 'Stop'
if (Get-Process OxygenNotIncluded -ErrorAction SilentlyContinue) { throw 'Exit ONI first.' }
$repo = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$upstream = "$repo\.bin\OniExtract2024"
$revision = '7073de3a94e984c3da8cf36a59190085cc05d0d1'
if (!(Test-Path $upstream)) {
    git clone https://github.com/cnctemaR/OniExtract2024.git $upstream
    if ($LASTEXITCODE) { throw 'Clone failed' }
    git -C $upstream checkout --detach $revision
}
if ((git -C $upstream rev-parse HEAD) -ne $revision -or (git -C $upstream status --porcelain --untracked-files=no)) {
    throw "Expected unmodified upstream $revision"
}
dotnet build "$PSScriptRoot\extract.csproj" -c Release
if ($LASTEXITCODE) { throw 'Build failed.' }
$mods = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Klei\OxygenNotIncluded\mods'
$file = "$mods\mods.json"
$config = Get-Content -LiteralPath $file -Encoding UTF8 -Raw | ConvertFrom-Json
$hostMod = $config.mods | Where-Object staticID -eq 'Lila.OniMcp'
if (!$hostMod.enabledForDlc.Count) { throw 'Enable Lila.OniMcp first.' }
$folder = 'OniExtract2024.Atlas'
$target = "$mods\local\$folder"
$installed = $config.mods | Where-Object staticID -eq 'OniExtract3'
if ($installed -and $installed.label.id -ne $folder) { throw 'Another edition of OniExtract is installed.' }
if (!$installed) {
    $config.mods += [pscustomobject]@{
        label = @{distribution_platform=0; id=$folder; title='OniExtract'; version=0}
        status=1; enabled=$false; enabledForDlc=@($hostMod.enabledForDlc); crash_count=0
        reinstall_path=$null; staticID='OniExtract3'
    }
} else { $installed.enabledForDlc = @($hostMod.enabledForDlc) }
New-Item -ItemType Directory -Force -Path $target | Out-Null
foreach ($name in 'OniExtract2024.dll','mod.yaml','mod_info.yaml','LICENSE') {
    Copy-Item -LiteralPath "$PSScriptRoot\bin\Release\net48\$name" -Destination $target
}
Copy-Item -LiteralPath $file -Destination "$repo\.bin\mods-before-atlas-$([DateTime]::UtcNow.Ticks).json"
[IO.File]::WriteAllText($file, ($config | ConvertTo-Json -Depth 32), [Text.UTF8Encoding]::new($false))
$atlas = "$env:LOCALAPPDATA\Lila.OniMcp\atlas"
New-Item -ItemType Directory -Force -Path $atlas | Out-Null
New-Item -ItemType File -Force -Path "$atlas\export.request" | Out-Null
Write-Output 'Launch ONI to the main menu to finish exporting.'
