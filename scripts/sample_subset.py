"""第二步：从图片目录里抽一个子集（例如 10 类 × 50 张 = 500 张）。

按类别子目录分组抽样，保持原来的「类别/文件」结构；源目录没有类别子目录时
（图片全在一层）当成一组，用 --total 控制张数。

用法（在项目根目录执行）：
    # CIFAR-10 训练集里抽 10 类 × 50 张 = 500 张
    python scripts/sample_subset.py --source data/raw/CIFAR-10/images/train \\
        --dest data/raw/CIFAR-10/subset_500 --per-class 50

    # Imagenette 验证集里抽 500 张，按文件名顺序（不随机）
    python scripts/sample_subset.py --source data/raw/Imagenette/images/val \\
        --dest data/raw/Imagenette/subset_500 --per-class 50 --order first

    # 只想要 200 张，各类尽量均衡
    python scripts/sample_subset.py --source ... --dest ... --total 200

抽完接着跑：
    python scripts/extract_features.py --source <子集目录> --name "我的 500 张" --features dino --umap-dim 2
"""
from __future__ import annotations

import argparse
import json
import random
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

EXT = {'.jpg', '.jpeg', '.png', '.bmp', '.webp'}


def group_images(source: Path):
    """按一级子目录分组；没有子目录时整层当一组。"""
    groups = {}
    for path in sorted(source.rglob('*')):
        if not path.is_file() or path.suffix.lower() not in EXT:
            continue
        relative = path.relative_to(source)
        group = relative.parts[0] if len(relative.parts) > 1 else ''
        groups.setdefault(group, []).append(path)
    return groups


def main():
    parser = argparse.ArgumentParser(description='按类别抽图片子集')
    parser.add_argument('--source', required=True, help='源图片目录（通常是 data/raw/<数据集>/images/<split>）')
    parser.add_argument('--dest', required=True, help='子集输出目录，例如 data/raw/CIFAR-10/subset_500')
    parser.add_argument('--per-class', type=int, default=50, help='每类取多少张，默认 50')
    parser.add_argument('--total', type=int, help='总张数上限（给了就按类别轮转分配，覆盖 --per-class）')
    parser.add_argument('--order', choices=['random', 'first'], default='random',
                        help='random 随机抽（默认），first 按文件名顺序取前 N 张')
    parser.add_argument('--seed', type=int, default=0, help='随机种子，默认 0')
    parser.add_argument('--force', action='store_true', help='目标目录非空时先清空')
    args = parser.parse_args()

    source = Path(args.source)
    dest = Path(args.dest)
    if not source.is_dir():
        raise SystemExit(f'源目录不存在：{source}')
    if dest.exists() and any(dest.iterdir()):
        if not args.force:
            raise SystemExit(f'目标目录非空：{dest}\n加 --force 会先清空它。')
        shutil.rmtree(dest)

    groups = group_images(source)
    if not groups:
        raise SystemExit(f'源目录里没有图片：{source}')
    names = sorted(groups)
    total_available = sum(len(v) for v in groups.values())
    print(f'源目录 {source}')
    print(f'  {len(names)} 组，共 {total_available} 张')

    rng = random.Random(args.seed)
    if args.total:
        quota = {name: 0 for name in names}
        remaining = args.total
        # 轮转分配，尽量均衡；某组不够就跳过，继续分给别的组
        while remaining > 0:
            progressed = False
            for name in names:
                if remaining <= 0:
                    break
                if quota[name] < len(groups[name]):
                    quota[name] += 1
                    remaining -= 1
                    progressed = True
            if not progressed:
                break
    else:
        quota = {name: min(args.per_class, len(groups[name])) for name in names}

    picked_total = 0
    summary = {}
    for name in names:
        files = groups[name]
        count = quota[name]
        if count <= 0:
            continue
        chosen = files[:count] if args.order == 'first' else rng.sample(files, count)
        for path in chosen:
            relative = path.relative_to(source)
            target = dest / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target)
        picked_total += len(chosen)
        summary[name or '(全部)'] = len(chosen)
        print(f'  {name or "(全部)":24s} {len(chosen):4d} / {len(files)}')

    info = {
        'source': str(source),
        'count': picked_total,
        'per_class': args.per_class,
        'total_limit': args.total,
        'order': args.order,
        'seed': args.seed,
        'classes': summary,
        'layout': '保持源目录的相对路径（类别/文件名）',
    }
    (dest / 'subset_info.json').write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding='utf-8')

    print(f'\n完成：{picked_total} 张 → {dest}')
    print('下一步：python scripts/extract_features.py --source "%s" --name "自定义名字" --features dino --umap-dim 2' % dest)


if __name__ == '__main__':
    main()
