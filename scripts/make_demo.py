"""生成开箱可用的合成示例（不需要联网、不需要任何数据集）。

用法：
    python scripts/make_demo.py                 # 没有示例时才会生成
    python scripts/make_demo.py --force         # 强制重生一份

网页第一次启动时如果没有可用的示例，server.py 会自动调用这里的同一段逻辑，
所以正常情况下不需要手动跑。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hdbscan_viz.demo import DEMO_ID, build_demo, ensure_demo  # noqa: E402
from hdbscan_viz.viz import list_examples  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description='生成合成示例（零下载）')
    parser.add_argument('--force', action='store_true', help='已有示例也重新生成')
    args = parser.parse_args()

    if args.force:
        print(f'已生成：{build_demo()}')
        return
    made = ensure_demo()
    if made:
        print(f'已生成：{made}')
    else:
        print(f'已有 {len(list_examples())} 个示例，跳过（要重生合成示例用 --force）')
    print(f'合成示例 ID：{DEMO_ID}')


if __name__ == '__main__':
    main()
