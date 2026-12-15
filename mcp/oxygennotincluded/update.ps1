param(
    [string]$GameDir = $env:ONI_GAME_DIR,
    [string]$ModsDir = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Klei\OxygenNotIncluded\mods'),
    [switch]$Background
)
$ErrorActionPreference = 'Stop'
$node = (Get-Command node.exe -ErrorAction Stop).Source

# 先在本地构建，确保退出游戏前已确认代码可以编译。
& (Join-Path $PSScriptRoot 'build.ps1') -GameDir $GameDir -ModsDir $ModsDir
if ($LASTEXITCODE -ne 0) { throw '构建失败，停止更新。' }

# 通过正常存档退出释放 DLL；脚本不会强制结束游戏进程。
$liveArgs = @((Join-Path $PSScriptRoot 'test\live.mjs'), '--quit')
if ($Background) { $liveArgs += '--background' }
& $node @liveArgs
if ($LASTEXITCODE -ne 0) { throw '游戏未能正常退出，停止安装。' }

# 游戏退出后安装刚构建的版本。
& (Join-Path $PSScriptRoot 'build.ps1') -GameDir $GameDir -ModsDir $ModsDir -Install
if ($LASTEXITCODE -ne 0) { throw '安装失败，停止重启测试。' }

# 启动游戏并验证新版本。
$testArgs = @((Join-Path $PSScriptRoot 'test\live.mjs') )
if ($Background) { $testArgs += '--background' }
& $node @testArgs
if ($LASTEXITCODE -ne 0) { throw '更新后的实机测试失败。' }
