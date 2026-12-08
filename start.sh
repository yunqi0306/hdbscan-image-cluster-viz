#!/usr/bin/env bash
# macOS / Linux 一键启动：没有 venv 就建，缺依赖就装，然后起服务。
set -euo pipefail
cd "$(dirname "$0")"

echo "============================================"
echo " HDBSCAN 六步可视化"
echo "============================================"

if [ ! -x "venv/bin/python" ]; then
  echo "[1/3] 没找到 venv，正在创建..."
  python3 -m venv venv
fi

if ! venv/bin/python -c "import hdbscan, sklearn, numpy, PIL" >/dev/null 2>&1; then
  echo "[2/3] 首次运行，正在安装依赖（约 100 MB）..."
  venv/bin/python -m pip install --upgrade pip --quiet
  venv/bin/python -m pip install -r requirements.txt
fi

echo "[3/3] 启动服务：http://127.0.0.1:8765/ （Ctrl+C 停止）"
exec venv/bin/python server.py "$@"
