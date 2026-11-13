"""把项目打包成一个可发布的精简目录 deploy/。

云沙箱里只装 numpy / scikit-learn / hdbscan，不提特征、不跑 UMAP，
所以这里只拷贝"运行可视化真正需要"的东西：

    server.py  viz.py  static/
    requirements.txt            # 精简依赖，不含 torch / umap / Pillow
    examples/<id>/metadata.json
    examples/<id>/features.npz  # PCA 50 维输入
    examples/<id>/embeddings.npz# UMAP-2D / UMAP-10D 缓存
    examples/<id>/thumbnails/

用法：
    python build_deploy.py                 # 默认打包三份 ≤4000 张的示例
    python build_deploy.py --all           # 连 5 万张那份一起打包（+124 MB）
    python build_deploy.py --examples "Imagenette demo_500"

改完前端后重新跑一次本脚本，再发布，线上就是最新的。
"""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DEST = ROOT / 'deploy'

# 云端保留的依赖：够跑 HDBSCAN + 核心距离，不需要 torch/umap/Pillow
REQUIREMENTS = """# 云端发布用的精简依赖：只保留运行可视化服务所需的部分
# 刻意不装 umap-learn / torch / Pillow —— 嵌入已在 embeddings.npz 里缓存好，
# 现场不需要再提特征或重跑降维，少了这几百 MB 装包时间和失败风险。
numpy>=2.0,<3
scikit-learn>=1.6,<2
hdbscan==0.8.44
"""

# 小示例：500 张两份 + 3925 张一份，合计约 30 MB
DEFAULT_EXAMPLES = ['CIFAR-10 demo_500', 'Imagenette demo_500', 'Imagenette images val']
BIG_EXAMPLE = 'CIFAR-10 images train'   # 50000 张，特征 74 MB + 缩略图 46 MB


def copy_examples(example_ids):
    (DEST / 'examples').mkdir(parents=True, exist_ok=True)
    for example_id in example_ids:
        src = ROOT / 'examples' / example_id
        if not (src / 'metadata.json').is_file():
            print(f'  跳过（不存在）：{example_id}')
            continue
        out = DEST / 'examples' / example_id
        out.mkdir(parents=True, exist_ok=True)
        for name in ('metadata.json', 'features.npz', 'embeddings.npz'):
            if (src / name).is_file():
                shutil.copy2(src / name, out / name)
        thumbs = src / 'thumbnails'
        if thumbs.is_dir():
            shutil.copytree(thumbs, out / 'thumbnails', dirs_exist_ok=True)
        size = sum(f.stat().st_size for f in out.rglob('*') if f.is_file())
        print(f'  {example_id:24s} {size / 1e6:6.1f} MB')


def main():
    parser = argparse.ArgumentParser(description='打包可发布的精简目录')
    parser.add_argument('--examples', nargs='*', help='指定要打包的示例名')
    parser.add_argument('--all', action='store_true', help='包含 5 万张那份')
    args = parser.parse_args()

    example_ids = args.examples or (DEFAULT_EXAMPLES + ([BIG_EXAMPLE] if args.all else []))

    if DEST.exists():
        shutil.rmtree(DEST)
    DEST.mkdir()
    for name in ('server.py', 'viz.py'):
        shutil.copy2(ROOT / name, DEST / name)
    shutil.copytree(ROOT / 'static', DEST / 'static')
    (DEST / 'requirements.txt').write_text(REQUIREMENTS, encoding='utf-8')

    print('示例：')
    copy_examples(example_ids)

    total = sum(f.stat().st_size for f in DEST.rglob('*') if f.is_file())
    print(f'\n完成：{DEST}')
    print(f'总体积 {total / 1e6:.1f} MB，可直接发布这个目录。')


if __name__ == '__main__':
    main()
