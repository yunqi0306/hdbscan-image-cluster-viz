"""无窗口命令行入口。直接运行显示使用帮助。"""
import argparse
import csv
import json
import numpy as np
from hdbscan_viz.core import (create_example, examples, cluster, cluster_sizes,
                              inline_progress, inline_done, FEATURE_BACKENDS, CNN_MODELS)


def main():
    parser = argparse.ArgumentParser(description='图像特征提取与 HDBSCAN 聚类')
    commands = parser.add_subparsers(dest='command')
    extract = commands.add_parser('extract', help='从文件夹或 ZIP 创建示例')
    extract.add_argument('--source', required=True)
    extract.add_argument('--name', required=True)
    extract.add_argument('--features', choices=FEATURE_BACKENDS, default='auto',
                         help='auto 有 torch 时用 CNN，否则退回颜色纹理；cnn 预训练 CNN；dino 等价于 cnn + dinov2-small；handcrafted 旧颜色纹理特征')
    extract.add_argument('--model', choices=CNN_MODELS, default='resnet18',
                         help='CNN 特征所用模型：resnet18 / resnet50 / dinov2-small（自监督，聚类效果更好）')
    extract.add_argument('--pca', type=int, default=None, help='PCA 维度，默认 CNN 64、手写特征 32')
    extract.add_argument('--id', default=None, help='输出目录名（data/processed/<id>），默认随机')
    commands.add_parser('list', help='列出示例 ID')
    run = commands.add_parser('cluster', help='从保存的特征运行聚类')
    run.add_argument('--example', required=True)
    run.add_argument('--min-cluster-size', type=int, default=10)
    run.add_argument('--min-samples', type=int, default=5)
    run.add_argument('--pca', type=int, default=None,
                     help='在该维度上重新做 PCA 再聚类（不改动已保存示例），不填则用 extract 时的维度')
    run.add_argument('--umap', action='store_true',
                     help='先 PCA 50 维再 UMAP 嵌入，然后跑 HDBSCAN（推荐：解开类间连续过渡）')
    run.add_argument('--umap-dim', type=int, default=10, help='UMAP 输出维度，默认 10')
    run.add_argument('--umap-neighbors', type=int, default=30, help='UMAP n_neighbors，默认 30')
    args = parser.parse_args()
    if args.command == 'extract':
        try:
            path = create_example(args.source, args.name, inline_progress,
                                  features=args.features, model=args.model, pca_dim=args.pca,
                                  example_id=args.id)
        finally:
            inline_done()
        print(f'保存完成，示例 ID：{path.name}\n目录：{path}')
    elif args.command == 'list':
        items = examples()
        for path, meta in items:
            print(f"{path.name}  {meta['name']}  {meta['count']} 张")
        if not items:
            print('暂无示例，请先 extract。')
    elif args.command == 'cluster':
        available = {p.name: p for p, _ in examples()}
        if args.example not in available:
            parser.error('示例 ID 不存在，请运行 list 查看。')
        path = available[args.example]
        model, coords = cluster(path, args.min_cluster_size, args.min_samples, print, pca_dim=args.pca,
                                umap=args.umap, umap_dim=args.umap_dim, umap_neighbors=args.umap_neighbors)
        meta = json.loads((path/'metadata.json').read_text(encoding='utf-8'))
        suffix = f'_d{args.pca}' if args.pca else ''
        if args.umap:
            suffix += f'_umap{args.umap_dim}n{args.umap_neighbors}'
        result = path/'results'/f'mcs{args.min_cluster_size}_ms{args.min_samples}{suffix}'
        result.mkdir(parents=True, exist_ok=True)
        with (result/'labels.csv').open('w', encoding='utf-8-sig', newline='') as f:
            writer = csv.writer(f)
            writer.writerow(['image', 'cluster', 'membership', 'outlier_score'])
            writer.writerows(zip(meta['images'], model.labels_, model.probabilities_, model.outlier_scores_))
        np.savez_compressed(result/'structures.npz', coords=coords,
            minimum_spanning_tree=model.minimum_spanning_tree_.to_numpy(),
            single_linkage_tree=model.single_linkage_tree_.to_numpy(),
            condensed_tree=model.condensed_tree_.to_numpy())
        summary = dict(min_cluster_size=args.min_cluster_size, min_samples=args.min_samples,
            pca_dim=args.pca, umap=bool(args.umap),
            umap_dim=args.umap_dim if args.umap else None,
            umap_neighbors=args.umap_neighbors if args.umap else None,
            clusters=len(set(model.labels_)-{-1}), noise=int(sum(model.labels_ == -1)), count=len(model.labels_))
        sizes = cluster_sizes(model.labels_)
        summary['cluster_sizes'] = {str(label): count for label, count in sizes}
        (result/'summary.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
        total = summary['count']
        listed = '，'.join(f'簇{label} {count} 张（{count/total*100:.1f}%）' for label, count in sizes[:12])
        if len(sizes) > 12:
            listed += f'，…共 {len(sizes)} 个簇'
        if not listed:
            listed = '没有形成任何簇'
        print(f"完成：{summary['clusters']} 个簇，{summary['noise']} 个噪声点（{summary['noise']/total*100:.1f}%）。")
        print(f'簇大小：{listed}')
        print(f'结果：{result}')
    else:
        parser.print_help()


if __name__ == '__main__':
    main()
