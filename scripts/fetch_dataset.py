"""第一步：下载数据集并解压成 data/raw 下的图片目录。

只做「下载 → 校验 → 解压 → （CIFAR-10）二进制转 PNG」，不抽样、不建 demo_500。

用法（在项目根目录执行）：
    python scripts/fetch_dataset.py --dataset imagenette
    python scripts/fetch_dataset.py --dataset cifar10
    python scripts/fetch_dataset.py --dataset cifar10 --dest D:/datasets
    python scripts/fetch_dataset.py --dataset imagenette --url https://镜像/imagenette2-320.tgz
    python scripts/fetch_dataset.py --dataset cifar10 --no-archive      # 转完删掉压缩包

产出：
    data/raw/Imagenette/images/{train,val}/<类别名>/*.JPEG    共 13394 张
    data/raw/CIFAR-10/images/{train,test}/<类别名>/*.png      共 60000 张（由 .bin 转码）

下一步：
    python scripts/sample_subset.py ...     # 抽子集（例如 10 类 × 50 张 = 500）
    python scripts/extract_features.py ...  # 提特征 + 降维，产出 npz
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
import tarfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hdbscan_viz.paths import RAW  # noqa: E402

IMAGENETTE_URL = 'https://s3.amazonaws.com/fast-ai-imageclas/imagenette2-320.tgz'
CIFAR_URL = 'https://www.cs.toronto.edu/~kriz/cifar-10-binary.tar.gz'
CIFAR_MD5 = 'c32a1d4ab5d03f1284b67883e8d87530'

# imagenette2-320 的目录名是 WordNet ID，落盘时换成可读类别名
IMAGENETTE_CLASS_MAP = {
    'n01440764': 'tench',
    'n02102040': 'english_springer',
    'n02979186': 'cassette_player',
    'n03000684': 'chain_saw',
    'n03028079': 'church',
    'n03394916': 'french_horn',
    'n03417042': 'garbage_truck',
    'n03425413': 'gas_pump',
    'n03445777': 'golf_ball',
    'n03888257': 'parachute',
}
CIFAR_CLASSES = ['airplane', 'automobile', 'bird', 'cat', 'deer',
                 'dog', 'frog', 'horse', 'ship', 'truck']


def md5_of(path: Path) -> str:
    digest = hashlib.md5()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, dest: Path, force: bool = False) -> Path:
    """流式下载到 dest；已存在则直接复用。先写 .part，完整后再改名。"""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.is_file() and not force:
        print(f'已存在，跳过下载：{dest.relative_to(ROOT)}（{dest.stat().st_size / 1e6:.1f} MB）')
        return dest
    part = dest.with_name(dest.name + '.part')
    print(f'下载 {url}')
    started = time.perf_counter()
    with urllib.request.urlopen(url, timeout=60) as resp, part.open('wb') as out:
        total = int(resp.headers.get('Content-Length') or 0)
        done = 0
        last = 0.0
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            now = time.perf_counter()
            if now - last > 0.4:
                last = now
                speed = done / max(1e-6, now - started) / 1e6
                total_text = f'{total / 1e6:.1f}' if total else '?'
                print(f'\r  {done / 1e6:7.1f}/{total_text} MB  {speed:5.1f} MB/s', end='', flush=True)
    print(f'\r  完成 {done / 1e6:.1f} MB，用时 {time.perf_counter() - started:.1f} 秒')
    part.replace(dest)
    return dest


def extract_tar(archive: Path, dest: Path):
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, 'r:gz') as tar:
        try:
            tar.extractall(dest, filter='data')   # Python 3.12+ 需要显式 filter
        except TypeError:
            tar.extractall(dest)


def fetch_imagenette(args) -> dict:
    root = Path(args.dest) / 'Imagenette'
    root.mkdir(parents=True, exist_ok=True)
    images = root / 'images'
    existing = sum(1 for _ in images.rglob('*.JPEG')) if images.is_dir() else 0

    if existing >= 13000 and not args.force:
        print(f'已解压过（{existing} 张 JPEG），跳过下载与解压。加 --force 可重来。')
    else:
        archive = download(args.url or IMAGENETTE_URL, root / 'imagenette2-320.tgz', force=args.force)
        tmp = root / '.extract'
        if tmp.exists():
            shutil.rmtree(tmp)
        print('解压压缩包…')
        extract_tar(archive, tmp)
        src = next(p for p in tmp.iterdir() if p.is_dir())
        for split in ('train', 'val'):
            split_dir = images / split
            split_dir.mkdir(parents=True, exist_ok=True)
            for wnid_dir in sorted((src / split).iterdir()):
                if not wnid_dir.is_dir():
                    continue
                name = IMAGENETTE_CLASS_MAP.get(wnid_dir.name, wnid_dir.name)
                target = split_dir / name
                if target.exists():
                    shutil.rmtree(target)
                shutil.move(str(wnid_dir), str(target))
            print(f'  {split}: {sum(1 for _ in split_dir.rglob("*.JPEG"))} 张')
        shutil.rmtree(tmp)
        if args.no_archive:
            archive.unlink(missing_ok=True)

    counts = {split: sum(1 for _ in (images / split).rglob('*.JPEG')) for split in ('train', 'val')}
    info = {
        'source': args.url or IMAGENETTE_URL,
        'name': 'Imagenette (imagenette2-320)',
        'description': 'ImageNet 中 10 个易分类类别的子集，320px 短边 JPEG',
        'total': sum(counts.values()),
        'splits': counts,
        'class_map': IMAGENETTE_CLASS_MAP,
        'layout': 'images/{train,val}/<类别名>/*.JPEG（WordNet ID 已换成可读名）',
    }
    (root / 'dataset_info.json').write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding='utf-8')
    return info


def fetch_cifar10(args) -> dict:
    root = Path(args.dest) / 'CIFAR-10'
    root.mkdir(parents=True, exist_ok=True)
    images = root / 'images'
    existing = sum(1 for _ in images.rglob('*.png')) if images.is_dir() else 0
    digest = CIFAR_MD5

    if existing >= 60000 and not args.force:
        print(f'已转码过（{existing} 张 PNG），跳过下载与转码。加 --force 可重来。')
    else:
        archive = download(args.url or CIFAR_URL, root / 'cifar-10-binary.tar.gz', force=args.force)
        digest = md5_of(archive)
        if digest != CIFAR_MD5:
            raise SystemExit(f'MD5 校验失败：期望 {CIFAR_MD5}，实际 {digest}。'
                             f'请删除 {archive.name} 后重试，或用 --url 指定镜像。')
        print(f'MD5 校验通过：{digest}')

        import numpy as np
        from PIL import Image

        tmp = root / '.extract'
        if tmp.exists():
            shutil.rmtree(tmp)
        print('解压压缩包…')
        extract_tar(archive, tmp)
        bin_dir = tmp / 'cifar-10-batches-bin'

        total = 0
        for batch in [f'data_batch_{i}.bin' for i in range(1, 6)] + ['test_batch.bin']:
            with (bin_dir / batch).open('rb') as handle:
                rows = np.frombuffer(handle.read(), dtype=np.uint8).reshape(-1, 3073)
            split = 'test' if batch.startswith('test') else 'train'
            for index, row in enumerate(rows):
                label = int(row[0])
                pixels = row[1:].reshape(3, 32, 32).transpose(1, 2, 0)
                target = images / split / CIFAR_CLASSES[label]
                target.mkdir(parents=True, exist_ok=True)
                Image.fromarray(pixels).save(target / f'{batch[:-4]}_{index:05d}.png')
                total += 1
            print(f'  已转换 {total}/60000', flush=True)
        shutil.rmtree(tmp)
        if args.no_archive:
            archive.unlink(missing_ok=True)

    counts = {split: sum(1 for _ in (images / split).rglob('*.png')) for split in ('train', 'test')}
    info = {
        'source': 'https://www.cs.toronto.edu/~kriz/cifar.html',
        'md5': digest,
        'total': sum(counts.values()),
        'train': counts['train'],
        'test': counts['test'],
        'classes': CIFAR_CLASSES,
        'layout': 'images/{train,test}/<类别名>/*.png（由官方 .bin 转码）',
    }
    (root / 'dataset_info.json').write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding='utf-8')
    return info


def main():
    parser = argparse.ArgumentParser(description='下载数据集并解压成 data/raw 下的图片目录')
    parser.add_argument('--dataset', choices=['imagenette', 'cifar10'], required=True)
    parser.add_argument('--dest', default=str(RAW), help=f'存放根目录，默认 {RAW}')
    parser.add_argument('--url', help='覆盖下载地址（镜像）')
    parser.add_argument('--force', action='store_true', help='已存在也重新下载并重新解压/转码')
    parser.add_argument('--no-archive', action='store_true', help='处理完删除压缩包')
    args = parser.parse_args()

    started = time.perf_counter()
    info = fetch_imagenette(args) if args.dataset == 'imagenette' else fetch_cifar10(args)
    print(f'\n完成，用时 {time.perf_counter() - started:.1f} 秒')
    print(f'  根目录：{Path(args.dest) / ("Imagenette" if args.dataset == "imagenette" else "CIFAR-10")}')
    print(f'  图片数：{info["total"]}')
    print('下一步：python scripts/sample_subset.py --source <图片目录> --dest <子集目录> --per-class 50')


if __name__ == '__main__':
    main()
