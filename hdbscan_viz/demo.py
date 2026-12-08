"""开箱可用的合成示例：不下载任何数据集也能跑通六步。

为什么需要它：仓库不含 data/（体积大、可重生成），别人 clone 下来是空的。
没有示例时网页下拉框是空的、什么都演示不了，于是「照 README 走」的第一步
就变成下载 300 MB 图片。这个模块用 numpy 生成一份 50 点的合成示例，
几何结构与真实特征空间同构（若干团 + 离群点），所以六步演示全部成立。

产物与 core.create_example() 完全同构，网页无从分辨：
    data/processed/<id>/metadata.json
    data/processed/<id>/thumbnails/<i>.jpg
    data/reduced/<id>/features.npz      features / cluster_features / coords
    data/reduced/<id>/embeddings.npz    embedding / dim / version / neighbors
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from hdbscan_viz.paths import PROCESSED, ensure_dirs, reduced_dir
from hdbscan_viz.viz import EMB_VERSION, N_NEIGHBORS

DEMO_ID = 'synthetic-blobs-50'
DEMO_NAME = 'Synthetic blobs 50'

# 四个团 + 六个离群点。坐标是手写的，保证「看起来就是一句话能讲清的那种数据」：
# 左下、左上、右上三团靠得近（考验 mcs），右下那团小而密，六个点散在空地上。
CENTERS = [
    ('blob_left',   (-2.9, -0.6), 0.52, 11, ( 70, 120, 200)),
    ('blob_top',    (-0.3,  2.5), 0.48, 11, ( 40, 165, 130)),
    ('blob_right',  ( 2.6,  1.2), 0.52, 11, (205, 130,  40)),
    ('blob_bottom', ( 2.9, -2.5), 0.38, 11, (150,  90, 190)),
]
OUTLIERS = [(-4.6, 3.0), (-3.6, -3.6), (1.2, -4.0), (4.7, 3.2), (-0.2, 4.6), (-1.8, -4.6)]
FEATURE_DIM = 384
CLUSTER_DIM = 12


def _sample_points(rng):
    pts, labels = [], []
    for name, center, spread, count, _color in CENTERS:
        for _ in range(count):
            pts.append((center[0] + rng.normal() * spread, center[1] + rng.normal() * spread))
            labels.append(name)
    for x, y in OUTLIERS:
        pts.append((x + rng.normal() * 0.12, y + rng.normal() * 0.12))
        labels.append('outlier')
    return np.asarray(pts, dtype=np.float64), labels


def _make_thumbnail(path: Path, xy, color, all_pts):
    """缩略图：把这一点在整体里的位置画个十字，再涂上它所属团的颜色。

    真实的示例里这里是图片本身；合成示例没有图，就画一张能看懂位置的示意图，
    六步里「点 ↔ 缩略图」的对应用得上。
    """
    from PIL import Image, ImageDraw

    size = 64
    img = Image.new('RGB', (size, size), (247, 248, 250))
    draw = ImageDraw.Draw(img)
    lo, hi = all_pts.min(axis=0), all_pts.max(axis=0)
    span = np.maximum(hi - lo, 1e-6)

    def px(p):
        return (8 + (p[0] - lo[0]) / span[0] * (size - 16),
                8 + (p[1] - lo[1]) / span[1] * (size - 16))

    for other in all_pts:
        x, y = px(other)
        draw.ellipse([x - 1, y - 1, x + 1, y + 1], fill=(205, 210, 220))
    x, y = px(xy)
    draw.ellipse([x - 5, y - 5, x + 5, y + 5], fill=color, outline=(255, 255, 255), width=2)
    img.save(path, 'JPEG', quality=88)


def build_demo(example_id: str = DEMO_ID, seed: int = 7) -> str:
    """生成（或覆盖）合成示例，返回示例 ID。幂等：重复调用直接重生一份。"""
    ensure_dirs()
    nprng = np.random.default_rng(seed)

    xy, class_names = _sample_points(nprng)
    n = len(xy)

    # 特征空间：把二维坐标抬到 384 维的随机子空间里，再加一点噪声。
    # 这样 PCA 与 UMAP 都能还原出团结构，六步的几何与真实特征示例一致。
    basis = nprng.normal(size=(FEATURE_DIM, 2)) * 0.6
    noise = nprng.normal(size=(FEATURE_DIM, n)).T * 0.12
    features = (xy @ basis.T + noise).astype(np.float32)
    features /= np.linalg.norm(features, axis=1, keepdims=True) + 1e-9

    coords = (xy - xy.mean(axis=0)) / np.maximum(xy.std(axis=0), 1e-9)
    cluster_features = nprng.normal(size=(n, CLUSTER_DIM)).astype(np.float32)
    # 前两维承载真实几何，其余维是轻噪声：PCA 到 12 维时结构不会被冲掉
    cluster_features[:, :2] = coords * 3.0
    cluster_features = cluster_features.astype(np.float32)

    color_of = {name: color for name, _c, _s, _n, color in CENTERS}
    color_of['outlier'] = (140, 146, 158)

    proc = PROCESSED / example_id
    thumbs = proc / 'thumbnails'
    thumbs.mkdir(parents=True, exist_ok=True)
    images = []
    for i, (point, cls) in enumerate(zip(xy, class_names)):
        _make_thumbnail(thumbs / f'{i}.jpg', point, color_of[cls], xy)
        images.append(f'{cls}/{i:03d}.jpg')

    meta = {
        'name': DEMO_NAME,
        'images': images,
        'count': n,
        'extractor': 'Synthetic 2-D blobs embedded to 384-d (no download required)',
        'backend': 'synthetic',
        'projection': 'L2 normalization, PCA to 12 dimensions; first 2 for display',
        'thumbnails': 'thumbnails/0.jpg…N-1.jpg，顺序与 images 一致',
        'skipped': [],
        'umap_dim': 2,
    }
    (proc / 'metadata.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2),
                                       encoding='utf-8')

    arrays = reduced_dir(example_id, create=True)
    np.savez_compressed(arrays / 'features.npz', features=features,
                        cluster_features=cluster_features, coords=coords.astype(np.float32))
    # 嵌入直接给二维坐标，并标上与 viz 一致的版本号：有缓存就不会触发 UMAP，
    # 于是「零下载跑起来」不需要装 umap-learn。
    np.savez_compressed(arrays / 'embeddings.npz',
                        embedding=coords.astype(np.float32), dim=2,
                        version=EMB_VERSION, neighbors=N_NEIGHBORS)
    return example_id


def ensure_demo() -> str | None:
    """没有任何示例时补一份合成示例；已有示例则什么都不做。"""
    from hdbscan_viz.viz import list_examples

    if list_examples():
        return None
    return build_demo()


if __name__ == '__main__':
    print(build_demo())
