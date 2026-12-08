@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================
echo  HDBSCAN 六步可视化
echo ============================================
echo.

if exist "venv\Scripts\python.exe" goto check_deps

echo [1/3] 没找到 venv，正在创建...
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo [ERROR] 没有找到 Python。请先安装 Python 3.11 以上版本：
  echo         https://www.python.org/downloads/
  echo         安装时记得勾选 "Add python.exe to PATH"。
  pause
  exit /b 1
)
%PY% -m venv venv
if errorlevel 1 (
  echo [ERROR] 创建 venv 失败。
  pause
  exit /b 1
)

:check_deps
"venv\Scripts\python.exe" -c "import hdbscan, sklearn, numpy, PIL" >nul 2>nul
if not errorlevel 1 goto run

echo [2/3] 首次运行，正在安装依赖（约 100 MB，一两分钟）...
"venv\Scripts\python.exe" -m pip install --upgrade pip --quiet
"venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
  echo.
  echo [ERROR] 依赖安装失败。国内网络可试镜像：
  echo         venv\Scripts\python.exe -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
  pause
  exit /b 1
)

:run
echo [3/3] 启动服务，浏览器会自动打开 http://127.0.0.1:8765/
echo       按 Ctrl+C 停止。
echo.
"venv\Scripts\python.exe" server.py %*

echo.
echo 服务已停止。
pause
