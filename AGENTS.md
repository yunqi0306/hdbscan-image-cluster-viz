# AGENTS.md — 给 AI 编码助手的运行说明

本文件写给「用户把仓库丢给你、让你把它跑起来」的 AI 助手。照下面的步骤做即可，
不需要读完全部源码，也不需要下载任何数据集。

## 一句话

纯 Python 标准库后端（`http.server`）+ 原生 JS/Canvas 前端的本地网页应用，用来分六步演示
HDBSCAN 的内部过程。**不联网也能跑**：仓库内置一个合成示例的生成器，首次启动自动生成。

## 跑起来（三步，约 1 分钟）

```bash
# 1. 建虚拟环境（Python 3.11+；Windows 用 venv\Scripts\python.exe 代替 venv/bin/python）
python -m venv venv

# 2. 只装必需依赖（约 100 MB，不含 torch）
venv/bin/python -m pip install -r requirements.txt

# 3. 启动（自动生成合成示例、自动开浏览器）
venv/bin/python server.py
```

- Windows：直接双击 `start.bat`（会自动建 venv、自动装依赖）。
- macOS / Linux：`bash start.sh`。
- 端口默认 8765，被占用时用 `venv/bin/python server.py --port 9000 --no-browser`。
- 中国大陆网络装依赖慢，加镜像：
  `venv/bin/python -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple`

## 怎么确认跑成功了

```bash
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8765/        # 期望 200
curl -s http://127.0.0.1:8765/api/examples                            # 期望有 "synthetic-blobs-50"
```

浏览器打开 <http://127.0.0.1:8765/>，顶部下拉框应已选中 **Synthetic blobs 50**，
六步导航（1–6）都能点，第 4 步会自动播放 10 秒动画。看到这些就算成功。

## 不要做这几件事

- **不要 `pip install torch torchvision transformers`**。它们只有「换真实图片数据集」时才需要，
  装一次几 GB，而网页跑起来完全不需要。确实需要时用 `requirements-optional.txt`。
- **不要下载 CIFAR-10 / Imagenette**。合成示例已经够演示全部六步；真实数据见 README
  的「三步生成自己的数据」，那是另一件事，用户明确要求时再做。
- **不要提交 `data/`、`models/`、`venv/`、`deploy/`**，都在 `.gitignore` 里，体积大且可重生成。
- **不要给前端引入构建工具**（npm / webpack / TypeScript）。这是刻意的取舍：
  改完 `web/app.js` 刷新页面即生效。

## 代码地图

| 路径 | 作用 |
| --- | --- |
| `server.py` | 唯一的服务入口：静态文件 + `/api/run`、`/api/embed`、`/api/examples` |
| `web/app.js` | 全部前端逻辑（六步绘制、播放器、交互），单文件、无依赖 |
| `hdbscan_viz/viz.py` | 把 hdbscan 的中间结果（MST、linkage、condensed tree、stability）导出成 JSON |
| `hdbscan_viz/core.py` | 提特征 + PCA + 建示例（写 `data/processed/<id>/` 与 `data/reduced/<id>/`） |
| `hdbscan_viz/demo.py` | 合成示例生成器（零下载，首次启动自动调用） |
| `hdbscan_viz/datasets.py` | 真实数据集下载 / 抽样（需要时才用） |
| `scripts/` | 命令行脚本：`make_demo.py`、`dataset.py`、`extract_features.py`、`build_deploy.py` |

## 数据契约（改代码前先看这个）

一个「示例」= 两个同名目录：

```
data/processed/<id>/metadata.json      name / images / count / umap_dim / backend / extractor
data/processed/<id>/thumbnails/<i>.jpg 与 images 顺序一致
data/reduced/<id>/features.npz         features (n,d) / cluster_features (n,12) / coords (n,2)
data/reduced/<id>/embeddings.npz       embedding (n,2) / dim / version=3 / neighbors
```

`embeddings.npz` 存在时不会触发 UMAP（所以不装 `umap-learn` 也能跑）。
`metadata.json` 里的 `images` 用于推断真实类别、算纯度；没有也能跑，只是不显示类别标签。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 页面下拉框是空的 | 手动跑 `venv/bin/python scripts/make_demo.py --force` |
| `ModuleNotFoundError: hdbscan` | `venv/bin/python -m pip install -r requirements.txt` |
| 端口被占用 | 已有实例在跑（关掉），或 `--port 9000` |
| Windows 终端中文乱码 | `start.bat` 里已经 `chcp 65001`；直接命令行跑先执行 `chcp 65001` |
| 第 4 步不动 | 点一下画面，或用底部控制条的播放按钮；系统开了「减少动态效果」时会直接给终态 |
