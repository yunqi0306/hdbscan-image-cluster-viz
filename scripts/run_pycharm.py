"""PyCharm 中右键此文件 → 运行，无需设置命令行参数。"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))   # 让脚本位于 scripts/ 时也能 import 到根目录的 main.py

# ===== 只需要修改这里 =====
ACTION = "cluster"  # cluster：聚类已保存示例；extract：提取新数据；list：查看示例
DATASET_PATH = str(ROOT / "data" / "raw" / "Imagenette" / "demo_500")  # extract 时改成图片文件夹或 ZIP 的真实路径
EXAMPLE_NAME = "Imagenette demo_500"
EXAMPLE_ID = "Imagenette demo_500"  # Imagenette val 全集（3925 张）；demo_500 为 1b5536a61d1c469cb90c406e8349752d
MIN_CLUSTER_SIZE = 26  # 3925 张取 200（≈5%）；160~280 区间结果完全一致（ARI 0.983）。500 张用 15
MIN_SAMPLES = 2      # 约 mcs/6；500 张时用 3
USE_UMAP = True         # True：PCA 50 → UMAP → HDBSCAN（推荐）；False：直接 PCA → HDBSCAN
UMAP_DIM = 10
UMAP_NEIGHBORS = 30
FEATURE_BACKEND = "dino"  # 仅 extract 生效：auto（有 torch 用 CNN）| cnn | dino（=cnn+dinov2-small）| handcrafted
CNN_MODEL = "dinov2-small"  # 仅 extract 且后端为 cnn/dino 时生效：resnet18 / resnet50 / dinov2-small
PCA_DIM = 12              # 仅 USE_UMAP=False 时生效；开启 UMAP 后内部会自动用 PCA 50
# ========================


def run():
    from main import main
    if ACTION == "extract":
        arguments = ["extract", "--source", DATASET_PATH, "--name", EXAMPLE_NAME,
                     "--features", FEATURE_BACKEND, "--model", CNN_MODEL]
        if PCA_DIM:
            arguments += ["--pca", str(PCA_DIM)]
    elif ACTION == "cluster":
        arguments = ["cluster", "--example", EXAMPLE_ID,
                     "--min-cluster-size", str(MIN_CLUSTER_SIZE),
                     "--min-samples", str(MIN_SAMPLES)]
        if USE_UMAP:
            arguments += ["--umap", "--umap-dim", str(UMAP_DIM),
                          "--umap-neighbors", str(UMAP_NEIGHBORS)]
        elif PCA_DIM:
            arguments += ["--pca", str(PCA_DIM)]
    elif ACTION == "list":
        arguments = ["list"]
    else:
        raise ValueError('ACTION 只能填写 extract、cluster 或 list')
    previous = sys.argv
    try:
        sys.argv = [__file__, *arguments]
        main()
    finally:
        sys.argv = previous


if __name__ == "__main__":
    run()


