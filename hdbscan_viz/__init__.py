"""HDBSCAN 图像聚类与离群检测的核心包。

- paths：数据目录约定（data/raw、data/processed、data/reduced）
- core：特征提取（颜色纹理 / ResNet / DINOv2）与示例构建、基础聚类
- viz：六步过程可视化所需的数据导出层（供 server.py 的网页接口调用）
"""

__all__ = ['paths', 'core', 'viz']
