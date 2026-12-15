@echo off
setlocal
set "PROJECT_DIR=%~dp0"
for %%I in ("%PROJECT_DIR%..") do set "ROOT_DIR=%%~fI\"
set "NODE=node.exe"
set "BUNDLED_NODE=%ROOT_DIR%tools\node-v26.13.1-win-x64"
if exist "%BUNDLED_NODE%\node.exe" set "NODE=%BUNDLED_NODE%\node.exe"
set "ENTRY=%PROJECT_DIR%server\scripts\main.js"
if not exist "%ENTRY%" (
  echo Error: server/scripts/main.js was not found in aigameassistant.
  exit /b 1
)
where node.exe >nul 2>nul || if not exist "%NODE%" (
  echo Error: install Node.js 26 with npm, or provide the bundled Windows Node.js runtime.
  exit /b 1
)
pushd "%PROJECT_DIR%"
"%NODE%" "%PROJECT_DIR%server\lilanode\scripts\initialize_workspace.cjs"
if errorlevel 1 (
  popd
  exit /b 1
)
set "PATH=%BUNDLED_NODE%;%PATH%"
if not defined PORT for /f %%P in ('node.exe -p "require('./server/config/main.json').port"') do set "PORT=%%P"
start "AI Game Assistant Server" /D "%PROJECT_DIR%" "%NODE%" "%ENTRY%"
start "" "http://127.0.0.1:%PORT%"
popd
endlocal
