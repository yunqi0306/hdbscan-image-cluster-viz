"""数据目录约定（唯一出处，其他模块都从这里取路径）。

    data/
    ├── raw/          原始数据集：解压后的图片目录、官方压缩包、csv
    ├── processed/    处理后的示例：metadata.json、thumbnails/、results/
    └── reduced/      降维后的数组：features.npz（特征 + PCA）、embeddings.npz（UMAP）

约定：
- 一个目录里有 metadata.json 才算"示例"，网页下拉框与命令行只认这种；
- 元数据与缩略图在 processed/<id>/，数组一律从 reduced/<id>/ 读，两边用同名目录对应；
- 三个目录都在 .gitignore 里（可重新生成，且体积大）。
"""
from __future__ import annotations

from pathlib import Path

# 包内文件，项目根目录在上两层
ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
RAW = DATA / 'raw'
PROCESSED = DATA / 'processed'
REDUCED = DATA / 'reduced'


def ensure_dirs():
    """首次运行/新建示例前确保三个目录存在。"""
    for path in (RAW, PROCESSED, REDUCED):
        path.mkdir(parents=True, exist_ok=True)


def processed_dir(example_id: str) -> Path:
    """示例的元数据目录：metadata.json、thumbnails/、results/。"""
    return PROCESSED / example_id


def reduced_dir(example_id: str, create: bool = False) -> Path:
    """示例的降维数组目录：features.npz、embeddings.npz。"""
    path = REDUCED / example_id
    if create:
        path.mkdir(parents=True, exist_ok=True)
    return path
