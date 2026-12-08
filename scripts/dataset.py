"""数据集下载 / 抽样 / 降维的命令行入口（项目根目录执行）。

    # 1) 下载并解压原始数据集（不做 demo_500 之类的固定子集）
    python scripts/dataset.py download --dataset all
    python scripts/dataset.py download --dataset cifar10 --force

    # 2) 从原始数据里抽一个小样本集（默认 500 张）
    python scripts/dataset.py subset --source data/raw/Imagenette/images/val \
        --name imagenette_val_500 --per-class 50 --strategy random --seed 42

    # 3) 特征提取 + PCA 降维，产出 data/processed/<id>/ 与 data/reduced/<id>/features.npz
    python scripts/dataset.py reduce --source data/raw/subsets/imagenette_val_500 \
        --name "Imagenette val 500" --features dino --pca 12

    # 4) 只换 PCA 维度，不重新提特征
    python scripts/dataset.py repca --example "Imagenette val 500" --pca 16

下载只碰 data/raw/；抽样写到 data/raw/subsets/；降维产物按 data/processed + data/reduced 分层。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))          # 让 scripts/ 下的脚本能 import 到 hdbscan_viz

from hdbscan_viz import core, datasets           # noqa: E402
from hdbscan_viz.paths import PROCESSED, REDUCED  # noqa: E402


def cmd_download(args):
    keys = list(datasets.DATASETS) if args.dataset == 'all' else [args.dataset]
    for key in keys:
        print(f'[{key}]')
        datasets.download(key, force=args.force, extract=not args.no_extract,
                          dry_run=args.dry_run)


def cmd_subset(args):
    datasets.make_subset(args.source, name=args.name, count=args.count,
                         per_class=args.per_class, seed=args.seed,
                         strategy=args.strategy, link=args.link, dry_run=args.dry_run)


def cmd_reduce(args):
    path = core.create_example(args.source, args.name, core.inline_progress,
                               features=args.features, model=args.model, pca_dim=args.pca)
    example_id = path.name
    print(f'\n示例 ID：{example_id}')
    print(f'  元数据与缩略图：{path}')
    print(f'  降维数组：{REDUCED / example_id / "features.npz"}')
    print('网页下拉框里可以直接选到它。')


def cmd_repca(args):
    dims = core.repca(args.example, pca_dim=args.pca, progress=print)
    print(f'\n完成：{args.example} 的聚类特征已重算为 {dims} 维（原始特征未改动）。')
    print(f'  文件：{REDUCED / args.example / "features.npz"}')


def main():
    parser = argparse.ArgumentParser(description='数据集下载 / 抽样 / 降维')
    sub = parser.add_subparsers(dest='command', required=True)

    down = sub.add_parser('download', help='下载并解压原始数据集')
    down.add_argument('--dataset', choices=['imagenette', 'cifar10', 'all'], default='all')
    down.add_argument('--force', action='store_true', help='压缩包与解压结果都重做')
    down.add_argument('--no-extract', action='store_true', help='只下载，不解压')
    down.add_argument('--dry-run', action='store_true', help='只打印将要做什么')
    down.set_defaults(func=cmd_download)

    subset = sub.add_parser('subset', help='从原始图片目录抽一个小样本集')
    subset.add_argument('--source', required=True, help='图片目录，如 data/raw/Imagenette/images/val')
    subset.add_argument('--name', help='子集名（也是目标文件夹名），默认 源目录名_张数')
    subset.add_argument('--count', type=int, default=500, help='总张数，默认 500（按类别平均分配）')
    subset.add_argument('--per-class', type=int, default=0, help='每类张数；给了就忽略 --count')
    subset.add_argument('--strategy', choices=['random', 'first'], default='random',
                        help='random 按 seed 随机抽；first 取每类前 N 张')
    subset.add_argument('--seed', type=int, default=42)
    subset.add_argument('--link', action='store_true', help='用硬链接代替复制（省空间，同盘有效）')
    subset.add_argument('--dry-run', action='store_true')
    subset.set_defaults(func=cmd_subset)

    reduce = sub.add_parser('reduce', help='特征提取 + PCA 降维，生成示例')
    reduce.add_argument('--source', required=True, help='图片目录或 ZIP')
    reduce.add_argument('--name', required=True, help='示例显示名')
    reduce.add_argument('--features', choices=core.FEATURE_BACKENDS, default='auto',
                        help='auto（有 torch 用 CNN）/ handcrafted / cnn / dino')
    reduce.add_argument('--model', choices=core.CNN_MODELS, default='resnet18',
                        help='cnn、dino 后端使用的模型')
    reduce.add_argument('--pca', type=int, default=None,
                        help='PCA 维度；默认 dino 12、cnn 64、handcrafted 32')
    reduce.set_defaults(func=cmd_reduce)

    repca = sub.add_parser('repca', help='只重做 PCA，不重新提特征')
    repca.add_argument('--example', required=True, help='示例 ID（data/processed/ 下的目录名）')
    repca.add_argument('--pca', type=int, default=None, help='新的 PCA 维度，默认沿用当前维度')
    repca.set_defaults(func=cmd_repca)

    args = parser.parse_args()
    try:
        args.func(args)
    except (ValueError, RuntimeError, FileNotFoundError) as exc:
        print(f'出错：{exc}')
        sys.exit(1)
    finally:
        core.inline_done()


if __name__ == '__main__':
    main()
