"""数据集的下载、解压、子集抽取，以及只重做 PCA 的降维。

边界：
- 只碰 data/raw/（原始数据、压缩包、抽出的子集），不生成 demo_500 之类的固定子集；
- 特征提取与首次降维仍在 core.create_example()，本模块只提供"下载"和"抽样"两件事，
  外加 repca() 在已有特征上换 PCA 维度，避免重跑特征提取。

CLI 见 scripts/dataset.py。
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import shutil
import tarfile
import time
import urllib.request
from pathlib import Path

from hdbscan_viz.paths import RAW, ensure_dirs

EXT = {'.jpg', '.jpeg', '.png', '.bmp', '.webp'}
DOWNLOAD_DIR = RAW / '_downloads'
SUBSET_DIR = RAW / 'subsets'

CIFAR10_CLASSES = ['airplane', 'automobile', 'bird', 'cat', 'deer',
                   'dog', 'frog', 'horse', 'ship', 'truck']

# Imagenette 的目录名是 WordNet ID，转成可读类名（与 data/raw/Imagenette/dataset_info.json 一致）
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

DATASETS = {
    'imagenette': {
        'url': 'https://s3.amazonaws.com/fast-ai-imageclas/imagenette2-320.tgz',
        'archive': 'imagenette2-320.tgz',
        'md5': None,          # 官方未提供校验值，改为校验解压后的张数
        'root': RAW / 'Imagenette',
        'expect': 13394,
    },
    'cifar10': {
        'url': 'https://www.cs.toronto.edu/~kriz/cifar-10-binary.tar.gz',
        'archive': 'cifar-10-binary.tar.gz',
        'md5': 'c32a1d4ab5d03f1284b67883e8d87530',
        'root': RAW / 'CIFAR-10',
        'expect': 60000,
    },
}


def human(size: float) -> str:
    for unit in ('B', 'KB', 'MB', 'GB'):
        if size < 1024 or unit == 'GB':
            return f'{size:.1f} {unit}'
        size /= 1024
    return f'{size:.1f} GB'


def count_images(root: Path) -> int:
    if not root.is_dir():
        return 0
    return sum(1 for p in root.rglob('*') if p.suffix.lower() in EXT)


def md5_of(path: Path) -> str:
    digest = hashlib.md5()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()


# ---------------------------------------------------------------- 下载

def _legacy_archive(name: str) -> Path | None:
    """老布局里压缩包放在数据集目录下，这里兼容一下，避免重复下载。"""
    for folder in (RAW / 'Imagenette', RAW / 'CIFAR-10'):
        candidate = folder / name
        if candidate.is_file():
            return candidate
    return None


def archive_ok(path: Path, spec: dict) -> bool:
    """压缩包是否可用：有 MD5 就比 MD5，没有就完整读一遍 tar（能读完即完整）。"""
    if spec['md5']:
        return md5_of(path) == spec['md5']
    try:
        with tarfile.open(path, 'r:gz') as tar:
            for _ in tar:
                pass
        return True
    except Exception:
        return False


def fetch_archive(key: str, force: bool = False, dry_run: bool = False) -> Path:
    """下载压缩包到 data/raw/_downloads/，已存在且校验通过则跳过。"""
    spec = DATASETS[key]
    ensure_dirs()
    DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)
    target = DOWNLOAD_DIR / spec['archive']

    if not target.is_file() and not force:
        legacy = _legacy_archive(spec['archive'])
        if legacy is not None:
            if archive_ok(legacy, spec):
                print(f'  复用已有压缩包：{legacy}')
                shutil.move(str(legacy), str(target))
            else:
                print(f'  已有压缩包不完整，忽略：{legacy}')

    if target.is_file() and not force:
        if archive_ok(target, spec):
            print(f'  已存在，跳过下载：{target.name}（{human(target.stat().st_size)}）')
            return target
        print(f'  压缩包不完整（可能下载中断），重新下载：{target.name}')
        target.unlink(missing_ok=True)

    if dry_run:
        print(f'  [dry-run] 将下载 {spec["url"]}\n           → {target}')
        return target

    print(f'  下载 {spec["url"]}')
    started = time.perf_counter()
    request = urllib.request.Request(spec['url'], headers={'User-Agent': 'hdbscan-viz/1.0'})
    part = target.with_suffix(target.suffix + '.part')
    with urllib.request.urlopen(request, timeout=60) as resp, part.open('wb') as out:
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
            if now - last > 0.5:
                last = now
                speed = done / max(now - started, 1e-6)
                percent = f'{done / total * 100:5.1f}%' if total else '  ?  '
                print(f'\r  {percent}  {human(done)} / {human(total) if total else "?"}  '
                      f'{human(speed)}/s', end='', flush=True)
    part.replace(target)
    print(f'\r  完成：{target.name}（{human(target.stat().st_size)}，'
          f'{time.perf_counter() - started:.1f} 秒）')

    if spec['md5']:
        actual = md5_of(target)
        if actual != spec['md5']:
            target.unlink(missing_ok=True)
            raise ValueError(f'MD5 校验失败：期望 {spec["md5"]}，实际 {actual}。已删除损坏文件。')
        print(f'  MD5 校验通过：{actual}')
    return target


# ---------------------------------------------------------------- 解压

def extract_imagenette(archive: Path, force: bool = False) -> Path:
    """tgz → data/raw/Imagenette/images/{train,val}/<可读类名>/*.JPEG。"""
    root = DATASETS['imagenette']['root']
    images = root / 'images'
    if count_images(images) >= DATASETS['imagenette']['expect'] and not force:
        print(f'  已解压，跳过：{images}（{count_images(images)} 张）')
        return images

    print('  解压 Imagenette（顺带把 WordNet ID 换成可读类名）…')
    root.mkdir(parents=True, exist_ok=True)
    started = time.perf_counter()
    done = 0
    with tarfile.open(archive, 'r:gz') as tar:
        for member in tar:
            if not member.isfile():
                continue
            parts = Path(member.name).parts        # imagenette2-320/train/n01440764/x.JPEG
            if len(parts) < 4 or parts[-1].startswith('.'):
                continue
            split, wnid, name = parts[-3], parts[-2], parts[-1]
            if split not in ('train', 'val') or Path(name).suffix.lower() not in EXT:
                continue
            dest = images / split / IMAGENETTE_CLASS_MAP.get(wnid, wnid) / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(member) as src, dest.open('wb') as out:
                shutil.copyfileobj(src, out)
            done += 1
            if done % 1000 == 0:
                print(f'\r  {done} 张…', end='', flush=True)
    print(f'\r  完成：{done} 张，{time.perf_counter() - started:.1f} 秒 → {images}')
    return images


def extract_cifar10(archive: Path, force: bool = False) -> Path:
    """官方二进制包 → data/raw/CIFAR-10/images/{train,test}/<类名>/*.png。"""
    from PIL import Image            # 只在真正解包时才需要 Pillow
    import numpy as np

    root = DATASETS['cifar10']['root']
    images = root / 'images'
    if count_images(images) >= DATASETS['cifar10']['expect'] and not force:
        print(f'  已解压，跳过：{images}（{count_images(images)} 张）')
        return images

    print('  解压 CIFAR-10 二进制包并转 PNG…')
    started = time.perf_counter()
    total = 0
    with tarfile.open(archive, 'r:gz') as tar:
        batches = [f'data_batch_{i}.bin' for i in range(1, 6)] + ['test_batch.bin']
        for batch in batches:
            stream = tar.extractfile('cifar-10-batches-bin/' + batch)
            rows = np.frombuffer(stream.read(), dtype=np.uint8).reshape(-1, 3073)
            if len(rows) != 10000:
                raise ValueError(f'{batch} 记录数异常：{len(rows)}')
            split = 'test' if batch.startswith('test') else 'train'
            for i, row in enumerate(rows):
                label = int(row[0])
                pixels = row[1:].reshape(3, 32, 32).transpose(1, 2, 0)
                dest = images / split / CIFAR10_CLASSES[label] / f'{batch[:-4]}_{i:05d}.png'
                dest.parent.mkdir(parents=True, exist_ok=True)
                Image.fromarray(pixels).save(dest)
                total += 1
            print(f'\r  {total}/60000', end='', flush=True)
    print(f'\r  完成：{total} 张，{time.perf_counter() - started:.1f} 秒 → {images}')
    return images


def download(key: str, force: bool = False, extract: bool = True, dry_run: bool = False) -> None:
    spec = DATASETS[key]
    images = spec['root'] / 'images'
    # 已经解压好了就完全不碰压缩包（哪怕它已损坏，也不影响使用）
    if extract and not force and count_images(images) >= spec['expect']:
        print(f'  已解压，跳过：{images}（{count_images(images)} 张）')
        return
    archive = fetch_archive(key, force=force, dry_run=dry_run)
    if dry_run or not extract:
        return
    if key == 'imagenette':
        extract_imagenette(archive, force=force)
    else:
        extract_cifar10(archive, force=force)


# ---------------------------------------------------------------- 子集

def make_subset(source, name: str | None = None, count: int = 500, per_class: int = 0,
                seed: int = 42, strategy: str = 'random', link: bool = False,
                dry_run: bool = False) -> Path:
    """从原始图片目录抽一个小样本集，写到 data/raw/subsets/<name>/<类名>/。

    per_class > 0 时按类别各取这么多张（忽略 count）；否则按 count 平均分配。
    strategy=random 用 seed 固定随机；first 按文件名顺序取前 N 张（复刻"每类前 50 张"那种规则）。
    """
    source = Path(source)
    if not source.is_dir():
        raise ValueError(f'源目录不存在：{source}')
    groups: dict[str, list[Path]] = {}
    for path in sorted(source.rglob('*')):
        if path.suffix.lower() not in EXT:
            continue
        rel = path.relative_to(source)
        groups.setdefault(rel.parts[0] if len(rel.parts) > 1 else 'images', []).append(path)
    if not groups:
        raise ValueError(f'源目录里没有图片：{source}')

    rng = random.Random(seed)
    k = per_class if per_class else max(1, round(count / len(groups)))
    picked: list[tuple[str, Path]] = []
    for label in sorted(groups):
        items = groups[label]
        chosen = items[:k] if strategy == 'first' else rng.sample(items, min(k, len(items)))
        picked.extend((label, path) for path in chosen)
    if not per_class and len(picked) > count:
        picked = rng.sample(picked, count)
    picked.sort()

    dest = SUBSET_DIR / (name or f'{source.name}_{len(picked)}')
    print(f'  源：{source}')
    print(f'  抽到 {len(picked)} 张，{len({label for label, _ in picked})} 个类别'
          f'（策略 {strategy}，seed={seed}）')
    if dry_run:
        print(f'  [dry-run] 将写到 {dest}')
        return dest
    if dest.exists():
        raise ValueError(f'目标已存在：{dest}（换个 --name 或先删掉）')
    for label, path in picked:
        out = dest / label / path.name
        out.parent.mkdir(parents=True, exist_ok=True)
        if link:
            try:
                os.link(path, out)
                continue
            except OSError:
                pass                      # 跨盘或文件系统不支持硬链接时退回复制
        shutil.copy2(path, out)
    print(f'  完成：{dest}（{"硬链接" if link else "复制"}，{count_images(dest)} 张）')
    return dest
