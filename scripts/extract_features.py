"""第三步：提特征 + 降维，产出可以直接给网页/命令行用的 npz。

一次运行做两件事：
  1. 提特征（颜色纹理 / ResNet / DINOv2）并 PCA 降维 → data/reduced/<id>/features.npz
  2. 可选再做 UMAP（--umap-dim N）→ data/reduced/<id>/embeddings.npz（一份 N 维嵌入）

元数据与缩略图写到 data/processed/<id>/。

嵌入维度 N 自己定：N=2 时网页能把它真实画出来，走六步可视化；
N>2 时平面放不下，网页只展示最终聚类结果。

用法（在项目根目录执行）：
    # DINOv2 特征 + PCA 12 维 + 二维嵌入（网页可看六步）
    python scripts/extract_features.py --source data/raw/CIFAR-10/subset_500 \\
        --name "CIFAR-10 500" --features dino --pca 12 --umap-dim 2

    # 同上，但嵌入要十维（网页只给最终结果）
    python scripts/extract_features.py --source ... --name ... --umap-dim 10

    # 换 ResNet18、PCA 64 维、不要 UMAP
    python scripts/extract_features.py --source <目录或ZIP> --name 我的数据 \\
        --features cnn --model resnet18 --pca 64

参数说明：
    --features  auto（有 torch 用 cnn，否则 handcrafted）/ handcrafted / cnn / dino
    --model     cnn 或 dino 后端用的骨干：resnet18 / resnet50 / dinov2-small
    --pca       PCA 维度；不填按后端默认（dino 12、cnn 64、handcrafted 32）
    --umap-dim  生成几维 UMAP 嵌入；默认 0 表示不生成
    --neighbors UMAP 的 n_neighbors，默认 30（与网页一致）
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import numpy as np  # noqa: E402

from hdbscan_viz import viz  # noqa: E402
from hdbscan_viz.core import (CNN_MODELS, FEATURE_BACKENDS, create_example,  # noqa: E402
                              inline_done, inline_progress)
from hdbscan_viz.paths import processed_dir, reduced_dir  # noqa: E402


def describe(example_id: str):
    """打印两个 npz 里各数组的形状，确认降维结果。"""
    for path in (reduced_dir(example_id) / 'features.npz',
                 reduced_dir(example_id) / 'embeddings.npz'):
        if not path.is_file():
            continue
        print(f'\n{path.relative_to(ROOT)}')
        with np.load(path) as data:
            for key in data.files:
                value = data[key]
                shape = 'x'.join(str(x) for x in value.shape) if value.shape else '标量'
                print(f'  {key:18s} {shape:12s} {value.dtype}')


def main():
    parser = argparse.ArgumentParser(description='提取特征并降维，产出 npz')
    parser.add_argument('--source', required=True, help='图片目录或 ZIP（按类别建子目录效果最好）')
    parser.add_argument('--name', required=True, help='示例显示名，网页下拉框里看到的那个')
    parser.add_argument('--id', help='输出目录名（data/processed/<id>），默认随机 uuid')
    parser.add_argument('--features', choices=FEATURE_BACKENDS, default='auto')
    parser.add_argument('--model', choices=CNN_MODELS, default='resnet18')
    parser.add_argument('--pca', type=int, help='PCA 维度，不填按后端默认')
    parser.add_argument('--umap-dim', type=int, default=0,
                        help='生成几维 UMAP 嵌入；2 可在网页看六步，>2 只看最终结果；0 表示不生成')
    parser.add_argument('--neighbors', type=int, default=30, help='UMAP n_neighbors，默认 30')
    parser.add_argument('--force-umap', action='store_true', help='已有 embeddings.npz 也重算')
    args = parser.parse_args()

    source = Path(args.source)
    if not source.exists():
        raise SystemExit(f'源路径不存在：{source}')

    try:
        dest = create_example(source, args.name, inline_progress,
                              features=args.features, model=args.model,
                              pca_dim=args.pca, example_id=args.id)
    finally:
        inline_done()

    example_id = dest.name
    meta = json.loads((dest / 'metadata.json').read_text(encoding='utf-8'))
    print(f'\n示例 ID：{example_id}')
    print(f'  后端：{meta["backend"]}  张数：{meta["count"]}  跳过：{len(meta.get("skipped") or [])} 张')
    print(f'  元数据与缩略图：{dest.relative_to(ROOT)}')

    if args.umap_dim:
        print()
        embed, computed = viz.ensure_embeddings(
            example_id, print, force=args.force_umap,
            neighbors=args.neighbors, dim=args.umap_dim)
        viz.set_umap_dim(example_id, args.umap_dim)
        print(f'嵌入维度：{embed.shape[1]} 维'
              f'（{"重新计算" if computed else "复用缓存"}）')

    describe(example_id)

    print('\n完成。两种用法：')
    print('  网页： python server.py  然后下拉框选「%s」' % args.name)
    print('  命令行：python main.py cluster --example "%s" --min-cluster-size 15 --min-samples 3' % example_id)


if __name__ == '__main__':
    main()
