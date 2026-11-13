"""HDBSCAN 六步过程的可视化数据导出层。

设计约束（与 core.py 的边界）：
- 只读取 examples/<id>/ 下 core.py 已经生成的产物，不修改它们；
- 额外生成一个 embeddings.npz 作为 UMAP 嵌入缓存（不碰 features.npz / results/）；
- 不导入 main.py，不改动任何 CLI 行为，保证旧结果可复现。

六个步骤各自的数据来源（全部可追溯到库或可验证的等价计算）：
1. 核心距离 / 互达距离   —— 自算：k=min_samples 的近邻距离。已交叉验证与库内 MST 权重一致（~1e-8）。
2. 互达距离图 / MST      —— 库：model.minimum_spanning_tree_
3. 单链接层次树          —— 库：model.single_linkage_tree_（scipy linkage 格式）
4. 凝聚树 + excess of mass —— 库：model.condensed_tree_ + hdbscan._hdbscan_tree.compute_stability
                              （cpdef，可直接调用，无需重写算法）
5. 最终簇 / 成员概率 / GLOSH —— 库：labels_ / probabilities_ / outlier_scores_ / exemplars_
6. 参数影响              —— 重新 fit，耗时随规模增长
"""
from __future__ import annotations

import argparse
import json
import os
import re
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
STORE = ROOT / 'examples'

# 嵌入空间的固定参数：与 core.cluster 的 UMAP 分支保持同一套设置，
# 保证网页里算出来的结果和你之前跑出来的 results/ 目录可以对照。
EMB_VERSION = 2
BASE_DIM = 50
N_NEIGHBORS = 30
MIN_DIST = 0.0
METRIC = 'cosine'
RANDOM_STATE = 42
SPACES = ('10d', '2d')
SPACE_INFO = {
    '10d': {'dim': 10, 'label': 'UMAP-10D（结果模式）',
            'note': 'HDBSCAN 在 10 维空间上运行。散点位置是 UMAP-2D 投影，仅用于显示；'
                    '核心距离圆与边长不代表真实距离。'},
    '2d': {'dim': 2, 'label': 'UMAP-2D（教学模式）',
           'note': 'HDBSCAN 直接在这张二维图上运行。散点位置、核心距离圆、MST 边长都是真实的。'},
}


# ---------------------------------------------------------------- 示例发现

def list_examples():
    """扫描 examples/*/metadata.json。数据集原始目录（无 metadata）自动跳过。"""
    items = []
    for meta_path in sorted(STORE.glob('*/metadata.json')):
        example_dir = meta_path.parent
        try:
            meta = json.loads(meta_path.read_text(encoding='utf-8'))
        except Exception:
            continue
        cache = example_dir / 'embeddings.npz'
        items.append({
            'id': example_dir.name,
            'name': meta.get('name', example_dir.name),
            'count': int(meta.get('count', 0)),
            'backend': meta.get('backend', '?'),
            'extractor': meta.get('extractor', ''),
            'has_embeddings': cache.is_file(),
            'results': sorted(p.name for p in (example_dir / 'results').glob('*') if p.is_dir()),
        })
    items.sort(key=lambda x: x['count'])
    return items


def _example_dir(example_id):
    path = STORE / example_id
    if not (path / 'metadata.json').is_file():
        raise ValueError(f'示例不存在：{example_id}')
    return path


def load_meta(example_id):
    return json.loads((_example_dir(example_id) / 'metadata.json').read_text(encoding='utf-8'))


def derive_labels(meta):
    """从 metadata['images'] 的路径推断真实类别，返回 (类别名列表, 每点的类别下标)。

    这些示例都是"按类别建子目录"保存的（如 imagenette/cassette_player/xxx.JPEG），
    所以第一段路径就是类别名；扁平目录退化为文件名里第一个分隔符前的部分。
    metadata 里没有 images 时返回空，前端会自动隐藏所有标签提示。
    """
    images = meta.get('images') or []
    names, index, mapping = [], [], {}
    for raw in images:
        path = str(raw).replace('\\', '/')
        if '/' in path:
            name = path.split('/')[0]
        else:
            name = re.split(r'[_.]', os.path.basename(path))[0]
        if not name:
            name = '未命名'
        if name not in mapping:
            mapping[name] = len(names)
            names.append(name)
        index.append(mapping[name])
    return names, index


def label_mix(labels, truth, names):
    """每个簇（含噪声和整体）里各种真实类别的张数与占比，按占比降序。

    这是给"鼠标移到簇上"用的：不占屏幕，但随时能看这一簇是纯的还是混的。
    """
    labels = np.asarray(labels)
    truth = np.asarray(truth)
    buckets = {'all': np.ones(len(labels), dtype=bool)}
    for value in np.unique(labels):
        buckets[str(int(value))] = labels == value
    mix = {}
    for key, mask in buckets.items():
        total = int(mask.sum())
        if total == 0:
            continue
        counts = np.bincount(truth[mask], minlength=len(names))
        order = np.argsort(counts)[::-1]
        mix[key] = {
            'n': total,
            'labels': [{'name': names[idx], 'count': int(counts[idx]), 'share': round(float(counts[idx] / total), 4)}
                       for idx in order if counts[idx] > 0],
        }
        mix[key]['purity'] = mix[key]['labels'][0]['share'] if mix[key]['labels'] else 0.0
    return mix


# ---------------------------------------------------------------- 嵌入缓存

def _make_umap(n_components, neighbors):
    import inspect
    try:
        import umap as umap_lib
    except ImportError as exc:  # 云端精简环境故意不装 umap，只靠缓存
        raise ValueError('当前环境没有 umap-learn，且该示例缺少嵌入缓存。'
                         '请在本地先运行：python viz.py embed --example "<示例名>"') from exc

    options = dict(n_components=n_components, n_neighbors=neighbors, min_dist=MIN_DIST,
                   metric=METRIC, random_state=RANDOM_STATE)
    params = inspect.signature(umap_lib.UMAP.__init__).parameters
    # 与 core.cluster 一致：umap>=0.6 显式锁 legacy 管线，避免默认值漂移导致结果变化
    if 'compatibility_layout' in params:
        options['compatibility_layout'] = True
    if 'n_jobs' in params:
        options['n_jobs'] = 1
    return umap_lib.UMAP(**options)


def ensure_embeddings(example_id, progress=None, force=False):
    """返回 (umap2d, umap10d). 缺失时离线计算并缓存到 examples/<id>/embeddings.npz。

    这是唯一耗时较长的步骤（500 张约 20 秒，5 万张约几分钟），
    因此只做一次，之后所有参数调整都复用。
    """
    example_dir = _example_dir(example_id)
    cache = example_dir / 'embeddings.npz'
    if cache.is_file() and not force:
        with np.load(cache) as data:
            if (int(data['version']) == EMB_VERSION and int(data['neighbors']) == N_NEIGHBORS
                    and {'umap2d', 'umap10d'} <= set(data.files)):
                size = data['umap2d'].shape[0]
                if size == len(load_meta(example_id)['images']):
                    return data['umap2d'], data['umap10d'], False

    from sklearn.decomposition import PCA

    with np.load(example_dir / 'features.npz') as data:
        raw = data['features']
    if progress:
        progress(f'生成嵌入：{raw.shape[0]} 个点，{raw.shape[1]} 维 → PCA {min(BASE_DIM, raw.shape[1])} 维…')
    base = PCA(n_components=min(BASE_DIM, raw.shape[1]), svd_solver='full',
               random_state=RANDOM_STATE).fit_transform(raw)

    started = time.perf_counter()
    if progress:
        progress(f'UMAP 二维嵌入（{raw.shape[0]} 个点）…')
    umap2d = _make_umap(2, N_NEIGHBORS).fit_transform(base)
    if progress:
        progress(f'UMAP 二维完成，{time.perf_counter() - started:.1f} 秒；继续十维嵌入…')
    umap10d = _make_umap(10, N_NEIGHBORS).fit_transform(base)
    np.savez_compressed(cache, umap2d=umap2d, umap10d=umap10d,
                        version=EMB_VERSION, neighbors=N_NEIGHBORS)
    if progress:
        progress(f'嵌入已缓存，共 {time.perf_counter() - started:.1f} 秒。')
    return umap2d, umap10d, True


def _display_coords(umap2d):
    """把二维嵌入缩放到 0..1，并用同一个比例缩放两个轴，保证圆画出来还是圆。"""
    view = np.asarray(umap2d, dtype=np.float64)
    view = view - view.min(axis=0)
    scale = float(view.max())
    if scale <= 0:
        scale = 1.0
    return view / scale, scale


# ---------------------------------------------------------------- 六个步骤

def _core_distances(x, min_samples):
    """第 1 步：核心距离 = 到第 min_samples 个最近邻的距离（不含自身）。"""
    from sklearn.neighbors import NearestNeighbors

    k = max(1, min(min_samples, len(x) - 1))
    distances, _ = NearestNeighbors(n_neighbors=k + 1).fit(x).kneighbors(x)
    return distances[:, -1]


def _children_map(condensed):
    """凝聚树里 cluster 节点的直接子节点（含点），用于讲 excess of mass。"""
    parent = condensed['parent']
    child = condensed['child']
    mapping = {}
    for p, c in zip(parent, child):
        mapping.setdefault(int(p), []).append(int(c))
    return mapping


def _points_under(node, children, n_points):
    """某个 cluster 节点下挂着的所有点编号（迭代遍历，避免大树的递归开销）。"""
    out = []
    stack = [node]
    while stack:
        current = stack.pop()
        for kid in children.get(current, ()):
            if kid < n_points:
                out.append(kid)
            else:
                stack.append(kid)
    return out


def analyze(example_id, min_cluster_size=10, min_samples=5, space='10d',
            progress=None, approx=None):
    """跑一次 HDBSCAN 并返回六步所需的全部数据（可直接 JSON 序列化）。"""
    if space not in SPACES:
        raise ValueError(f'space 只能是 {SPACES} 之一')
    example_dir = _example_dir(example_id)
    meta = load_meta(example_id)

    embed_started = time.perf_counter()
    umap2d, umap10d, computed = ensure_embeddings(example_id, progress)
    embed_seconds = time.perf_counter() - embed_started

    x = np.asarray(umap2d if space == '2d' else umap10d, dtype=np.float64)
    display, display_scale = _display_coords(umap2d)
    n = len(x)
    if not 2 <= min_cluster_size <= n:
        raise ValueError(f'min_cluster_size 必须在 2 到 {n} 之间')
    if not 1 <= min_samples < n:
        raise ValueError(f'min_samples 必须小于 {n} 且至少为 1')
    if approx is None:
        approx = n > 20000

    import hdbscan
    from hdbscan._hdbscan_tree import compute_stability, get_clusters

    if progress:
        progress(f'运行 HDBSCAN（{n} 个点 × {x.shape[1]} 维，mcs={min_cluster_size}, '
                 f'ms={min_samples}, {"近似" if approx else "精确"} MST）…')
    fit_started = time.perf_counter()
    model = hdbscan.HDBSCAN(min_cluster_size=min_cluster_size, min_samples=min_samples,
                            gen_min_span_tree=True, approx_min_span_tree=approx).fit(x)
    fit_seconds = time.perf_counter() - fit_started

    # ---- 第 1 步：核心距离；并与 MST 上的互达距离交叉校验
    core = _core_distances(x, min_samples)
    mst = model.minimum_spanning_tree_.to_numpy()
    source = mst[:, 0].astype(np.int64)
    target = mst[:, 1].astype(np.int64)
    weight = mst[:, 2].astype(np.float64)
    raw_distance = np.linalg.norm(x[source] - x[target], axis=1)
    mreach = np.maximum.reduce([core[source], core[target], raw_distance])
    mreach_error = float(np.abs(mreach - weight).max()) if len(weight) else 0.0

    # ---- 第 4 步：凝聚树 + 稳定性（直接调用库内 cpdef 函数，不重写算法）
    condensed = model.condensed_tree_.to_numpy()
    own_stability = {int(k): float(v) for k, v in compute_stability(condensed).items()}
    effective = dict(own_stability)
    labels_recomputed, prob_recomputed, _ = get_clusters(
        condensed, effective, 'eom', False, False, 0.0, 0, float('inf'))
    selected = {int(c) for c in model.condensed_tree_._select_clusters()}
    children = _children_map(condensed)

    # ---- 标签映射：selected 升序 → 0..k-1（与库的 get_clusters 一致，下面会断言）
    ordered_selected = sorted(selected)
    label_of_node = {node: index for index, node in enumerate(ordered_selected)}
    # 每个簇节点"出生"时的 lambda（即它从父簇里分出来的位置），画凝聚树和讲稳定性都要用
    births = {int(c): float(lam) for c, lam in
              zip(condensed['child'], condensed['lambda_val']) if int(c) >= n}
    # 复刻库里的 excess of mass 判定（get_clusters 的 eom 分支）：
    # 自底向上（节点号从大到小）累加子簇稳定性，若子簇之和更大就放弃当前簇、把稳定性上推。
    # 这里显式重算一遍，是为了记录"子树之和 vs 自身"，也就是为什么某个簇没有被选中。
    root_node = min(own_stability)
    working = dict(own_stability)
    bottom_up = {}
    for node in sorted(own_stability, reverse=True):
        if node == root_node:
            continue
        subtree_sum = float(sum(working[c] for c in children.get(node, ()) if c >= n))
        bottom_up[node] = subtree_sum
        if subtree_sum > working[node]:
            working[node] = subtree_sum
    cluster_nodes = []
    for node in sorted(own_stability):
        subtree_sum = bottom_up.get(node, 0.0)
        is_selected = node in selected
        if node == root_node:
            decision = 'root'
        elif is_selected:
            decision = 'selected'
        elif subtree_sum > own_stability[node]:
            decision = 'merged_into_children'   # 子树更值钱，这个簇被拆开
        else:
            decision = 'absorbed_into_parent'   # 被上层簇吸收
        members = _points_under(node, children, n) if node >= n else []
        cluster_nodes.append({
            'node': node,
            'label': label_of_node.get(node, -1),
            'size': len(members),
            'birth_lambda': births.get(node),
            'own_stability': own_stability[node],
            'effective_stability': float(effective[node]),
            'subtree_stability': subtree_sum,
            'decision': decision,
            'selected': is_selected,
        })

    labels = np.asarray(model.labels_)
    duplicates = [c['node'] for c in cluster_nodes
                  if c['selected'] and c['size'] != int((labels == c['label']).sum())]
    # 我复刻的自底向上累加必须和库 mutate 之后的稳定性一致。
    # 注意库里 subtree_stability 是 C 的 float（32 位），大数值下累积误差约 1e-4，
    # 所以这里用相对误差判定，并记录最大相对偏差，而不是要求逐位相等。
    stability_rel_error = max(
        (abs(working[node] - effective[node]) / max(1.0, abs(effective[node]))
         for node in working), default=0.0)
    stability_mismatch = [node for node in working
                          if abs(working[node] - effective[node]) / max(1.0, abs(effective[node])) > 1e-5]
    # exemplars_ 每个簇可能给多个候选代表图，取第一个作为该簇的代表
    exemplars = []
    raw_exemplars = getattr(model, 'exemplars_', None)
    if raw_exemplars is not None:
        for item in raw_exemplars:
            picked = np.atleast_1d(item)
            if picked.size:
                exemplars.append(int(picked.ravel()[0]))

    sizes = {}
    for value, count in zip(*np.unique(labels[labels >= 0], return_counts=True)):
        sizes[str(int(value))] = int(count)

    # 真实类别（来自 metadata 的目录名）：只用于 hover 提示，不参与任何计算
    label_names, label_index = derive_labels(meta)
    mix = label_mix(labels, label_index, label_names) if label_index else {}

    step1_note = ('核心距离用 NearestNeighbors 自算，并与库内 MST 边权交叉校验：'
                  f'最大偏差 {mreach_error:.2e}')
    payload = {
        'example': {'id': example_id, 'name': meta.get('name', example_id),
                    'count': int(meta.get('count', n)), 'backend': meta.get('backend', '?'),
                    'extractor': meta.get('extractor', '')},
        'space': {'key': space, **SPACE_INFO[space],
                  'display_is_geometry': space == '2d'},
        'params': {'min_cluster_size': int(min_cluster_size), 'min_samples': int(min_samples),
                   'approx_mst': bool(approx), 'n_neighbors': N_NEIGHBORS,
                   'cluster_selection': 'eom'},
        'timing': {'embed_seconds': round(embed_seconds, 2), 'fit_seconds': round(fit_seconds, 3),
                   'embeddings_computed': bool(computed)},
        'checks': {'mreach_vs_mst_max_error': mreach_error,
                   'labels_match_library': bool(np.array_equal(labels_recomputed, labels)),
                   'probabilities_match_library': bool(np.allclose(
                       prob_recomputed, np.asarray(model.probabilities_), atol=1e-9)),
                   'selected_size_mismatch': duplicates,
                   'stability_replication_mismatch': stability_mismatch,
                   'stability_rel_error': stability_rel_error,
                   'step1_note': step1_note},
        'points': np.round(display, 5).tolist(),
        'core': np.round(core, 6).tolist(),
        'core_display': np.round(core / display_scale, 6).tolist(),
        'edges': [[int(s), int(t), round(float(w), 6)] for s, t, w in zip(source, target, weight)],
        'edge_range': [float(weight.min()), float(weight.max())] if len(weight) else [0.0, 0.0],
        'linkage': np.round(model.single_linkage_tree_.to_numpy(), 6).tolist(),
        'condensed': {'parent': condensed['parent'].astype(int).tolist(),
                      'child': condensed['child'].astype(int).tolist(),
                      'lambda': np.round(condensed['lambda_val'], 6).tolist(),
                      'size': condensed['child_size'].astype(int).tolist()},
        'point_count': n,
        'max_lambda': float(condensed['lambda_val'].max()) if len(condensed) else 0.0,
        'clusters': cluster_nodes,
        'labels': labels.astype(int).tolist(),
        'probabilities': np.round(np.asarray(model.probabilities_), 5).tolist(),
        'outlier_scores': np.round(np.asarray(model.outlier_scores_), 5).tolist(),
        'exemplars': exemplars,
        'true_labels': {'names': label_names, 'index': label_index},
        'label_mix': mix,
        'summary': {'clusters': len(ordered_selected),
                    'noise': int((labels == -1).sum()),
                    'noise_pct': round(float((labels == -1).mean() * 100), 2),
                    'sizes': sizes},
    }
    if progress:
        progress(f'完成：{payload["summary"]["clusters"]} 个簇，'
                 f'{payload["summary"]["noise_pct"]}% 噪声，HDBSCAN 耗时 {fit_seconds:.2f} 秒。')
    return payload


# ---------------------------------------------------------------- 自检 CLI

def dump(example_id, min_cluster_size, min_samples, space):
    """打印数值摘要，用于人工核对与库自带图对齐。"""
    payload = analyze(example_id, min_cluster_size, min_samples, space, progress=print)
    checks = payload['checks']
    print('\n=== 自检 ===')
    print(f"互达距离 vs 库内 MST 权重，最大偏差：{checks['mreach_vs_mst_max_error']:.2e}")
    print(f"labels 与库输出一致：{checks['labels_match_library']}")
    print(f"membership 与库输出一致：{checks['probabilities_match_library']}")
    print(f"选中簇的成员数异常项：{checks['selected_size_mismatch'] or '无'}")
    print(f"稳定性复刻与库不一致的节点：{checks['stability_replication_mismatch'] or '无'}"
          f"（最大相对偏差 {checks['stability_rel_error']:.2e}）")
    print('\n=== 簇（按节点号） ===')
    print(f"{'节点':>6} {'标签':>4} {'张数':>6} {'自身稳定':>9} {'生效稳定':>9}  判定")
    for item in payload['clusters']:
        print(f"{item['node']:>6} {item['label']:>4} {item['size']:>6} "
              f"{item['own_stability']:>9.2f} {item['effective_stability']:>9.2f}  {item['decision']}")
    summary = payload['summary']
    mix = payload['label_mix']
    if mix:
        print('\n=== 每个簇的真实类别构成（hover 提示的内容） ===')
        for key in sorted(mix, key=lambda k: (k != 'all', int(k) if k != 'all' else -2)):
            item = mix[key]
            title = '整体' if key == 'all' else ('噪声' if key == '-1' else f'簇 {key}')
            top = '、'.join(f"{x['name']} {x['share'] * 100:.0f}%" for x in item['labels'][:4])
            print(f"{title:>6} {item['n']:>6} 张 · 纯度 {item['purity'] * 100:5.1f}% · {top}")
    print(f"\n结果：{summary['clusters']} 个簇，{summary['noise']} 个噪声点"
          f"（{summary['noise_pct']}%），规模 {summary['sizes']}")
    print(f"耗时：嵌入 {payload['timing']['embed_seconds']} 秒（新建={payload['timing']['embeddings_computed']}），"
          f"HDBSCAN {payload['timing']['fit_seconds']} 秒")
    return payload


def main():
    parser = argparse.ArgumentParser(description='HDBSCAN 可视化数据导出层')
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('list', help='列出可用于网页的示例')
    embed = sub.add_parser('embed', help='预生成 UMAP 嵌入缓存')
    embed.add_argument('--example', required=True)
    embed.add_argument('--force', action='store_true')
    show = sub.add_parser('dump', help='跑一次并打印六步数值摘要')
    show.add_argument('--example', required=True)
    show.add_argument('--mcs', type=int, default=26)
    show.add_argument('--ms', type=int, default=2)
    show.add_argument('--space', choices=SPACES, default='10d')
    args = parser.parse_args()

    if args.command == 'list':
        for item in list_examples():
            flag = '已缓存' if item['has_embeddings'] else '需首次生成嵌入'
            print(f"{item['id']}  {item['name']}  {item['count']} 张  {flag}")
    elif args.command == 'embed':
        ensure_embeddings(args.example, print, force=args.force)
    else:
        dump(args.example, args.mcs, args.ms, args.space)


if __name__ == '__main__':
    main()
