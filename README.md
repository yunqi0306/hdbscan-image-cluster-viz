# 无窗口 Python 原型 / PyCharm 使用说明

本版本只保留数据处理与命令行入口，后续可接网页后端。

## 网页可视化（HDBSCAN 六步过程）

不用装 Flask 之类的额外依赖，标准库起服务即可，断网也能跑：

```
venv\Scripts\python.exe server.py          # 打开 http://127.0.0.1:8765
```

页面把 HDBSCAN 拆成六步，一屏切换，参数滑块实时重算：

1. 核心距离 / 互达距离（虚线圆半径＝真实核心距离，细线连到第 min_samples 近邻）
2. 互达距离下的最小生成树（进来自动空树，播放才一条条长出来；短边/中长边/长边三档）
3. 单链接层次树（灰色虚线标出每个候选簇的出生高度，这一步还不判定谁被选中）
4. 压缩凝聚树 + excess of mass（右侧表格给出每个候选簇"选中/拆开/吸收"的判决）
5. 簇、成员概率、GLOSH 离群分数（悬停看缩略图、真实标签与本簇纯度，点簇只看这一簇）
6. 调参（拖 mcs/ms 观察簇的出现与塌缩）

**散点图缩放（第 1/2/5/6 步）**：滚轮以鼠标位置为不动点缩放（上限 40×），放大后按住左键拖动平移，
双击复位。缩放后画面外的点与 MST 边会被剔除，5 万点也不掉帧；点的大小随缩放最多放大 1.8 倍，
方便看簇内的密度差异。第 3、4 步是树形图，不参与缩放。**每一步各自记住自己的视野**：在第 1 步放大
盯着某个圆，切到第 5 步不会仍停在那个圆上；切回来时看到的就是离开时那一屏。

**绘图区底部留了 52px**：图例和播放控制条是浮在画布上的，之前只留 18px，点云最下面一排会被压在
它们下面，看起来像被切掉了。现在数据方框的下边永远在它们上方，无论窗口多高。

**第 1 步的圆是真实半径**：`半径(px) = core_display × 画布边长 × 缩放倍数`，所以圆周严格落在第
`min_samples` 近邻身上——圆心连到那个邻居的细线，长度就是半径。散点本身是固定大小的小方点，不再
用点的大小暗示密度。圆上只标核心距离（数据量）；像素是显示量、随窗口和缩放变，只在 tooltip 里给。
真实半径在 ×1 下常常只有几个像素，画布右下角有「放大到最大圆」按钮，一键把视角推到核心距离最大的点。

**每一步都会先说明"此刻已知 / 还不知道"**：右栏每步开头有一块灰底小字，写清算法这一步手里有什么、
还缺什么。诚实性是这套演示的底线——第 2 步画面上不该出现任何只有第 4/5 步才知道的东西（簇数、簇色、
成员概率、GLOSH 都算），所以那些信息到对应步骤才出现。第 2 步的「回看」按钮是唯一的例外，且必须由
你手动打开（见下）。

**第 2 步进来是一条都没连的空树**：树是这一步要现场长出来的东西，一进来就画好完整树等于把答案提前
摆在桌上。所以**每次重新运行**（换数据集、拖动 mcs/ms）之后第一次进入第 2 步都从 0 条边开始，播放到底
才是完整树；此时画面上只有灰色散点和青色的"下一对要连的点"。散点在未开「回看」时统一灰色、画得略浅
略小——它不携带任何信息，好让深色的边显出来。

**切到别的步骤再切回来，现场原样保留**：已连到哪里、倍速、是否在播、「回看」开关、缩放与平移位置，
都在离开时记下来，回来时还原，不用为了看一眼第 3 步就把动画重播一遍。讲课时可以放心在步骤之间来回跳。

**「回看：按最终簇上色」**：第 2 步画布右上角的按钮，默认关闭。打开后散点变成第 5 步的簇色，顶部与
图例也恢复簇号、噪声数、hover 里的纯度与成员概率。它存在的意义只有一个：在完整树上讲"树最后是沿着
哪些边界断开的"，翻开的动作本身就在说明这是回看，不是算法此刻的结论。换数据集/调参数会自动关回去。

**第 2 步可以播放 MST 生长**：画布右下角有播放条。点「▶ 播放」（或按空格）后，MST 的边按互达距离
从小到大一条条长出来——这就是 HDBSCAN 建树的真实顺序，不是另编的动画脚本。暂停时可以用 `|◀` `▶|`
（或 `B` / `N`）一次退/进一条，也可以拖动进度条跳到任意一条边；倍速只影响播放节奏，不影响单步。

暂停时画面上会用亮青色圈出**下一条边要连的两个点**（连同它们各自的核心距离小圆），但不会提前画那条
线——"接下来这条会不会是桥"要留到它真的连上。左上角同时给出读数：`已连 372/499 · w=0.154 · λ=6.5 ·
组件 128`。连通分量从 n 一路减到 1，就是第 3 步那棵层次树的来历。

放大到看不见整体时，用 `|◀` `▶|` 单步走到的那条边可能整条都在画面外。这种情况下视野会自动跟到
这条边的中点，并在播放条旁边给一行「视野已跟到下一条边」——是跳转就说跳转，不做无声的位移。

两点要说在前面：
- 500 点的 UMAP 图里，MST 前 90% 的边都发生在簇内部，长度只有一两个像素，×1 下肉眼几乎看不出变化。
  想看清"簇内怎么连成一片"，滚轮放大一个簇就行；真正的结构集中在最后几条长边上，它们在播放时会
  一条一条慢慢出现，那正是停下讲解的位置。
- 5 万点时基准时长自动拉长到 12 秒（否则一帧要连上百条边，看起来就是刷屏）。点层与已连边层都缓存
  在离屏画布上，稳定帧只贴两张图，帧率不随点数上升。

**hover 看单点**：鼠标指到任意一点，那一层透明画布上会立刻画出**这个点自己的核心距离圆**——真实半径的
虚线圆、连到第 `min_samples` 近邻的半径线；同时弹出卡片给出核心距离与真实标签，其中「核心距离」下面
一行写明它＝到第 `min_samples` 近邻的距离，第 1 步还会给出"画成圆是几像素"。簇号、本簇纯度、成员概率、
GLOSH 只在第 4 步之后出现（或第 2 步打开「回看」时）。圆小到一两个像素时，点旁会提示滚轮放大。
放大后再 hover，圆会跟着一起放大，细密的簇也能看清。

**簇内类别构成（hover 查看，页面上不显示）**：把鼠标移到图例里的"簇 N / 噪声"标签（第 4 步起才有），或第 5 步
右侧簇表格的任意一行，会弹出这一簇包含哪些真实类别、各占多少张与百分比、纯度是多少。
类别来自 `metadata.json` 里 `images` 的目录名（如 `imagenette/cassette_player/xxx.JPEG` → `cassette_player`），
只用于对照，不参与任何聚类计算；`metadata.json` 没有 `images` 时自动隐藏。

整页只有一种空间：**HDBSCAN 直接跑在二维 UMAP 嵌入上**，散点位置、核心距离圆、MST 边长全部几何真实，
屏幕上没有任何"看着像几何、其实不是"的东西。（十维空间的运行结果仍由 `core.py` 的主流程给出，
可视化页不再混搭两种空间。）

数据来自 `examples/*/metadata.json`，下拉框直接选，不会列出原始数据集目录（如 `examples/CIFAR-10`）。

首次打开某份数据需要生成 UMAP 嵌入（二维 + 十维各一次），之后缓存在
`examples/<示例ID>/embeddings.npz`，不再重算。预生成可以提前跑：

```
venv\Scripts\python.exe viz.py embed --example "Imagenette demo_500"
venv\Scripts\python.exe viz.py list
venv\Scripts\python.exe viz.py dump --example "Imagenette demo_500" --mcs 26 --ms 2 --space 10d
```

`dump` 会打印自检结果（互达距离与库内 MST 权重的偏差、labels/membership 是否与库一致、
稳定性复刻的偏差），用来确认网页上的数字没有算歪。

演示时可以直接打开某一步：
`http://127.0.0.1:8765/?step=4&mcs=26&ms=2&example=Imagenette%20demo_500`

规模实测（精确 MST，UMAP 十维空间）：500 张 0.02 秒、3925 张约 0.2 秒、50000 张 3.8 秒。
前端仍按规模分档：≤20000 点滑块连续实时重算；更大的数据改成"松开滑块才重算"，避免连续拖动排队。
首次生成嵌入（二维 + 十维各一次）的实测耗时：500 张 12 秒、50000 张 117 秒。

1. PyCharm 打开本目录，选择 Python 3.11–3.13 解释器（推荐独立虚拟环境）。
2. 在 PyCharm Terminal 中执行：
   python -m pip install -r requirements.txt
3. 提取图片文件夹或 ZIP：
   python main.py extract --source "D:\datasets\images" --name "我的示例" --features dino
   （--features 可省略，默认 auto 即 ResNet18；dino 用自监督 DINOv2-small，聚类效果最好；handcrafted 为旧的颜色纹理特征）
4. 查看示例 ID：
   python main.py list
5.    将下面的 ID 替换为上一步输出：
   python main.py cluster --example 示例ID --min-cluster-size 10 --min-samples 5

extract 与 cluster 运行时，终端用单行刷新显示进度：已处理/总数、百分比、处理速度、已用时间、预计剩余；完成后该行自动清除，不会刷屏。

若使用 PyCharm Run Configuration：脚本选 main.py，Parameters 填 list，或填上述 extract/cluster 后的完整参数（不含 python main.py）；工作目录选本项目目录。
直接右键运行 main.py 会输出帮助，不会弹窗。

文件：
- core.py：读取图像、提取特征、保存示例、执行 HDBSCAN。
- main.py：命令行入口。
- viz.py：网页用的六步中间量导出层（不修改 core.py 行为）。
- server.py：标准库 http.server 起的本地服务。
- static/：单页前端，原生 JS + Canvas，无构建步骤。
- requirements.txt：所需依赖，不再需要 matplotlib。
- examples/：已保存示例，包含特征、缩略图、元数据。现有合成颜色示例仅用于流程验证。

每个示例目录 examples/示例ID/ 的内容：
- features.npz：L2 归一化特征、PCA 聚类特征、二维坐标。
- thumbnails/：全部缩略图放在这一个文件夹里，文件名 0.jpg…N-1.jpg，顺序与 metadata.json 的 images 一致。
- metadata.json：显示名、原始文件路径列表、张数、跳过原因、缩略图说明。

聚类输出保存在 examples/示例ID/results/mcs参数_ms参数/（若 cluster 时指定了 --pca，目录名追加 _d维度，如 mcs20_ms3_d12）：
- labels.csv：图片名称、簇编号、成员强度、GLOSH 离群分数。
- structures.npz：最小生成树、层次树、凝聚树、二维坐标，留给后续网页使用。
- summary.json：参数、簇数、噪声数、总张数、pca_dim，以及 cluster_sizes（每个簇的张数，键为簇编号）。同一示例同一参数再次运行会覆盖该结果目录中的结果文件。
聚类结束时终端还会打印一行“簇大小”，按张数从多到少列出每个簇及其占比，超过 12 个簇时只列前 12 个。

当前限制：
特征有三种后端，由 extract 的 --features 选择（run_pycharm.py 中为 FEATURE_BACKEND）：
- handcrafted：颜色直方图 + 空间颜色 + 梯度，242 维，PCA 到 32 维。不需要 torch。描述的是画面配色，无法区分 CIFAR-10 这种按物体形状分类的数据集，仅适合按色调分组的场景。
- cnn：预训练 ResNet18（ImageNet）全局平均池化，512 维，PCA 到 64 维。需要 torch + torchvision，CPU 上约 73 张/秒。
- dino：DINOv2-small 自监督 ViT-S/14 的 CLS token，384 维，PCA 到 64 维。等价于 --features cnn --model dinov2-small。需要 torch + transformers，CPU 上约 15 张/秒。
- auto：装了 torch 就用 cnn（ResNet18），否则退回 handcrafted。默认值。

--model 可选 resnet18 / resnet50 / dinov2-small，仅对 cnn、dino 后端生效。
DINOv2 权重放在 models/dinov2-small/，缺失时自动从 HF 镜像（默认 https://hf-mirror.com，可用环境变量 HF_ENDPOINT 覆盖）下载约 85 MB。
默认 PCA 维度：dino 12、cnn 64、handcrafted 32。
cluster 支持 --pca 维度：用示例中保存的原始特征重新降维后再聚类，不需要重新 extract；指定时结果目录名追加 _d维度，避免覆盖不同维度的结果。

自监督特征（dino）明显优于 ImageNet 监督特征（cnn）。CIFAR-10 test 10000 张实测：
- kNN(k=10) 准确率：颜色特征 38.6% → ResNet18 82.2% → DINOv2 95.6%
- 真实标签轮廓系数（5000 张抽样）：ResNet18 0.042 → DINOv2 0.149（PCA 12 维时 0.364）
- HDBSCAN（精确 MST、PCA 12 维、mcs=15、ms=2）：11 个簇、31.4% 噪声，ARI 0.358（ResNet18 最好只有 0.061）
- 簇构成：ship 99.6%、airplane 96.4%、horse 99.4%、deer 99.3% 为高纯度单类簇；automobile+truck、cat+dog 各合并为一簇（语义相邻，合理）；frog+bird 混为一簇，另有若干 bird 小碎片
- 维度不能太高：DINOv2 特征在 12 维最优，16 维开始碎片化，24 维以上退化成"一个大簇"（96 维时 75.9% 挤一簇）
- 注意：本项目的 cluster() 使用精确最小生成树（approx_min_span_tree=False），与 hdbscan 默认的近似 MST 结果会有少量差异，对照数据时需保持一致

至少 5 张有效图片，张数不设上限（张数越多，提取与聚类耗时、内存占用越高）；损坏图片跳过，原因记录在 metadata.json。
聚类使用 PCA 后的低维特征，二维坐标仅用于未来展示。
噪声 -1 不等于业务异常，离群分数不是概率。
当前不支持往已有示例追加图片，需要重新创建示例。

## 线上分享（不占本机、关掉也不影响）

```bash
python build_deploy.py      # 生成精简的 deploy/（约 30 MB，含三份示例）
```

把 `deploy/` 发布出去后得到一个 https 链接，别人用浏览器直接打开就能用：
滑块实时重算、缩略图、hover 看簇内类别构成全部可用，算力在云端沙箱里，本机关掉也不影响。

与本地版的差别（都是刻意的）：
- 云端只装 numpy / scikit-learn / hdbscan，**不装 torch / umap-learn / Pillow**。嵌入已在
  `embeddings.npz` 里缓存，云端不需要提特征也不需要重跑降维，装包少了几百 MB 也少了几处失败点。
- 因此云端**不能新建示例**，只能看已打包的这几份；`--all` 可把 5 万张那份一起打包（多 124 MB，首屏明显变慢）。
- 云沙箱只有一个 HTTP 端口，`server.py` 已改成读 `PORT` 环境变量并监听 `0.0.0.0`；本地运行时行为不变（8765、只听本机、自动开浏览器）。
- 分享链接带 `?sharecode=`，**必须整条链接发出去**，去掉后对方只会看到"链接不完整"。
- 改完前端或 `viz.py` 后，重跑 `python build_deploy.py` 再发布一次，线上才会更新。

## PyCharm 点击运行（推荐）
打开 run_pycharm.py，右键 → 运行 run_pycharm，无需填写运行参数。
默认聚类现有的 60 张合成测试图片。
处理自己的数据：将顶部 ACTION 改为 "extract"，DATASET_PATH 改为真实文件夹或 ZIP 路径，修改 EXAMPLE_NAME，然后点击运行。
保存完成后复制输出的示例 ID，填入 EXAMPLE_ID，将 ACTION 改回 "cluster" 再运行。
ACTION="list" 可列出所有示例。结果显示在 PyCharm 的 Run 面板，不会弹窗。
解释器选择本项目 venv/Scripts/python.exe。

## CIFAR-10 数据（已下载）
examples/CIFAR-10/cifar-10-binary.tar.gz：全量官方格式数据包，MD5 c32a1d4ab5d03f1284b67883e8d87530。
镜像来自 MindSpore 文档：https://mindspore-website.obs.cn-north-4.myhuaweicloud.com/notebook/datasets/cifar-10-binary.tar.gz
examples/CIFAR-10/images/train：50000 张 PNG；images/test：10000 张 PNG。
examples/CIFAR-10/demo_500：10 类各取训练批次中前 50 张，共 500 张；它们是全量数据的副本，不是额外样本。
examples/1e34290f02224106a7cd20d77690a041：CIFAR-10 test 10000 张的 DINOv2 特征示例（recommended）。
examples/19fa495a44734d25ba2d1c9e3f455faf：同一批图的 ResNet18 特征示例，用于对比。

run_pycharm.py 默认 ACTION="cluster"、EXAMPLE_ID="1e34290f02224106a7cd20d77690a041"、PCA_DIM=12、mcs=15/ms=2，右键运行即得到 11 个簇的结果。
重新提取：ACTION="extract"，DATASET_PATH 保持 demo_500 路径。每次会创建新的唯一 ID，请复制控制台输出的 ID 到 EXAMPLE_ID，再切回 cluster。
不要将 DATASET_PATH 指向整个 examples 或整个 CIFAR-10 目录，这会重复读取原图、子集或缩略图。
已取消单次张数上限，可直接指向全量 images/train 或 images/test；但张数越大，特征提取越慢、HDBSCAN 的精确最小生成树越吃内存与时间，建议先用子集验证参数。
类别文件夹名称不会参与特征计算，因此无监督聚类不会保证得到 10 个簇。
