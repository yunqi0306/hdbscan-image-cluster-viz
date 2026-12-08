from pathlib import Path
import io, json, sys, time, unicodedata, uuid, zipfile
import numpy as np
from PIL import Image, ImageOps
from sklearn.decomposition import PCA
from sklearn.preprocessing import normalize
import hdbscan

# 包内文件，项目根目录在上两层
from hdbscan_viz.paths import PROCESSED, REDUCED, ROOT, ensure_dirs

EXT = {'.jpg', '.jpeg', '.png', '.bmp', '.webp'}
WIDTH = 78
FEATURE_BACKENDS = ('auto', 'handcrafted', 'cnn', 'dino')
CNN_MODELS = ('resnet18', 'resnet50', 'dinov2-small')
DINO_MODELS = ('dinov2-small',)
MODEL_DIR = ROOT / 'models'

def fmt_seconds(sec):
    sec = int(round(max(0.0, sec)))
    if sec < 60: return f'{sec} 秒'
    if sec < 3600: return f'{sec//60} 分 {sec%60:02d} 秒'
    return f'{sec//3600} 时 {sec%3600//60:02d} 分'

def _char_width(ch):
    return 2 if unicodedata.east_asian_width(ch) in ('W', 'F') else 1

_line_open=False

def inline_progress(msg):
    """终端单行刷新进度：按显示宽度截断补齐，避免中文导致折行。"""
    global _line_open
    used=0; kept=[]
    for ch in msg:
        w=_char_width(ch)
        if used+w>WIDTH: break
        kept.append(ch); used+=w
    sys.stdout.write('\r'+''.join(kept)+' '*(WIDTH-used))
    sys.stdout.flush()
    _line_open=True

def inline_done():
    """在进度行收尾换行，保留最后一条进度，避免快任务什么都看不到。"""
    global _line_open
    if _line_open:
        sys.stdout.write('\n')
        sys.stdout.flush()
        _line_open=False

def feature(im):
    a = np.asarray(im.resize((64,64)), dtype=np.float32)/255
    hist = np.concatenate([np.histogram(a[:,:,c], bins=16, range=(0,1))[0]/4096 for c in range(3)])
    small = np.asarray(im.resize((8,8)), dtype=np.float32).ravel()/255
    gray = a.mean(axis=2)
    texture = np.array([np.abs(np.diff(gray,axis=k)).mean() for k in (0,1)])
    return np.concatenate([hist, small*.2, texture]).astype('float32')

def torch_available():
    try:
        import torch  # noqa: F401
        import torchvision  # noqa: F401
        return True
    except Exception:
        return False

_CNN_CACHE={}

def ensure_dino_weights(model_name='dinov2-small'):
    """本地 models/<模型>/ 缺文件时，从 HF 镜像下载权重，返回模型目录。"""
    import os, urllib.request
    dest = MODEL_DIR / model_name
    needed = ('config.json', 'preprocessor_config.json', 'model.safetensors')
    if all((dest/name).is_file() and (dest/name).stat().st_size > 0 for name in needed): return dest
    endpoint = os.environ.get('HF_ENDPOINT', 'https://hf-mirror.com').rstrip('/')
    dest.mkdir(parents=True, exist_ok=True)
    for name in needed:
        target = dest/name
        if target.is_file() and target.stat().st_size > 0: continue
        part = target.with_name(target.name + '.part')
        with urllib.request.urlopen(f'{endpoint}/facebook/{model_name}/resolve/main/{name}', timeout=300) as resp, part.open('wb') as out:
            while True:
                chunk = resp.read(1 << 20)
                if not chunk: break
                out.write(chunk)
        part.replace(target)
    return dest

def _dino_preprocess(processor):
    """把 AutoImageProcessor 包装成 (PIL) -> (3,H,W) 张量，与 torchvision transform 用法一致。"""
    return lambda im: processor(images=im, return_tensors='pt')['pixel_values'][0]

def _cnn_extractor(model_name='resnet18', device=None):
    """惰性加载特征网络，返回 (网络, 预处理, 设备)。支持 torchvision ResNet 与 transformers DINOv2。"""
    import torch
    if model_name not in CNN_MODELS: raise ValueError(f'不支持的模型 {model_name}，可选 {CNN_MODELS}')
    dev=torch.device(device or ('cuda' if torch.cuda.is_available() else 'cpu'))
    key=(model_name,str(dev))
    if key not in _CNN_CACHE:
        if model_name in DINO_MODELS:
            from transformers import AutoImageProcessor, AutoModel
            path=ensure_dino_weights(model_name)
            net=AutoModel.from_pretrained(str(path),local_files_only=True)
            prep=_dino_preprocess(AutoImageProcessor.from_pretrained(str(path),local_files_only=True))
        else:
            from torchvision import models, transforms
            builders={'resnet18':(models.resnet18,models.ResNet18_Weights.DEFAULT),
                      'resnet50':(models.resnet50,models.ResNet50_Weights.DEFAULT)}
            build,weights=builders[model_name]
            net=build(weights=weights)
            net.fc=torch.nn.Identity()          # 只要全局平均池化后的特征向量
            prep=transforms.Compose([transforms.Resize(224),transforms.ToTensor(),
                transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225])])
        _CNN_CACHE[key]=(net.to(dev).eval(),prep,dev)
    return _CNN_CACHE[key]

def cnn_features(images, model_name='resnet18', device=None, batch=None):
    """对一批 PIL 图片批量提特征，返回 (n, d) float32。"""
    import torch
    net,prep,dev=_cnn_extractor(model_name,device)
    if batch is None: batch = 32 if model_name in DINO_MODELS else 64
    out=[]
    with torch.no_grad():
        for i in range(0,len(images),batch):
            x=torch.stack([prep(im) for im in images[i:i+batch]]).to(dev)
            y=net(x)
            y=y.last_hidden_state[:,0,:] if model_name in DINO_MODELS else y.flatten(1)   # DINOv2 取 CLS token
            out.append(y.cpu().numpy().astype('float32'))
    return np.concatenate(out) if out else np.empty((0,0),dtype='float32')

def create_example(source, name, progress=lambda x: None, features='auto', model='resnet18', pca_dim=None,
                   example_id=None):
    """从图片目录或 ZIP 建一个示例。

    example_id 给定时用它作目录名（data/processed/<id>、data/reduced/<id>），
    否则用随机 uuid；同名目录已存在会报错，避免覆盖旧结果。
    """
    source=Path(source); entries=[]
    if source.is_dir():
        entries=[(str(p.relative_to(source)),p) for p in sorted(source.rglob('*')) if p.suffix.lower() in EXT]
        archive=None
    else:
        archive=zipfile.ZipFile(source)
        entries=[(x.filename,x) for x in archive.infolist() if Path(x.filename).suffix.lower() in EXT and not x.is_dir()]
    if features=='auto': features='cnn' if torch_available() else 'handcrafted'
    if features=='dino': features='cnn'; model='dinov2-small'
    if features not in ('handcrafted','cnn'): raise ValueError(f'特征后端只能是 {FEATURE_BACKENDS} 之一')
    if features=='cnn' and model not in CNN_MODELS: raise ValueError(f'不支持的模型 {model}，可选 {CNN_MODELS}')
    batch=(32 if model in DINO_MODELS else 64) if features=='cnn' else 1
    vectors=[]; thumbs=[]; names=[]; skipped=[]; pending=[]
    total=len(entries); step=max(1,total//100)
    if features=='cnn':
        progress(f'加载特征模型 {model}…')
        _cnn_extractor(model)          # 提前加载，避免模型加载时间被算进提取速度
    started=time.perf_counter()
    try:
        for i,(label,item) in enumerate(entries):
            try:
                if archive and item.file_size>30*1024*1024: raise ValueError('图片超过 30 MB')
                raw=io.BytesIO(archive.read(item)) if archive else item
                with Image.open(raw) as src:
                    im=ImageOps.exif_transpose(src).convert('RGB')
                    thumb=im.copy(); thumb.thumbnail((160,160))
                    if features=='cnn': pending.append(im)      # CNN 需要凑批才能算
                    else: vectors.append(feature(im)[None,:])
                    thumbs.append(thumb); names.append(label)
            except Exception as e: skipped.append(f'{label}: {e}')
            if pending and len(pending)>=batch:
                vectors.append(cnn_features(pending, model)); pending=[]
            if (i+1)%step==0 or i+1==total:
                used=time.perf_counter()-started
                speed=(i+1)/used if used>0 else 0.0
                left=(total-i-1)/speed if speed>0 else 0.0
                progress(f'提取特征 {i+1}/{total}  {(i+1)/total*100:5.1f}%  {speed:6.1f} 张/秒  已用 {fmt_seconds(used)}  剩余 {fmt_seconds(left)}')
        if pending: vectors.append(cnn_features(pending, model)); pending=[]
    finally:
        if archive: archive.close()
    inline_done()
    count=sum(len(v) for v in vectors)
    if count<5: raise ValueError('至少需要 5 张可读取图片。')
    progress(f'特征矩阵 {count} × {vectors[0].shape[1]}，正在做 PCA 降维…')
    x=normalize(np.vstack(vectors))
    default_dims = 12 if model in DINO_MODELS else 64 if features=='cnn' else 32
    dims=min(pca_dim or default_dims,len(x)-1,x.shape[1])
    reduced=PCA(n_components=dims,svd_solver='full').fit_transform(x)
    coords=reduced[:,:2]
    inline_done()
    ensure_dirs()
    example_id=example_id or uuid.uuid4().hex
    dest=PROCESSED/example_id
    if dest.exists(): raise ValueError(f'示例已存在：{dest}（换一个 --id，或先删掉该目录）')
    dest.mkdir()
    npz_dir=REDUCED/example_id; npz_dir.mkdir(parents=True, exist_ok=True)
    thumb_dir=dest/'thumbnails'; thumb_dir.mkdir()
    thumb_step=max(1,len(thumbs)//50)
    for i,im in enumerate(thumbs):
        im.save(thumb_dir/f'{i}.jpg')
        if (i+1)%thumb_step==0 or i+1==len(thumbs): progress(f'保存缩略图 {i+1}/{len(thumbs)}')
    np.savez_compressed(npz_dir/'features.npz',features=x,cluster_features=reduced,coords=coords)
    source_desc=('RGB histogram + spatial color + gradient v1' if features=='handcrafted'
                 else f'DINOv2-small (self-supervised ViT-S/14, CLS token, {x.shape[1]}-d)' if model in DINO_MODELS
                 else f'pretrained {model} (ImageNet) global average pooling')
    backend='handcrafted' if features=='handcrafted' else 'dinov2' if model in DINO_MODELS else 'cnn'
    meta={'name':name or source.stem,'images':names,'count':len(names),'extractor':source_desc,'backend':backend,
          'projection':f'L2 normalization, PCA to {dims} dimensions; first 2 for display',
          'thumbnails':'thumbnails/0.jpg…N-1.jpg，顺序与 images 一致','skipped':skipped}
    (dest/'metadata.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
    return dest

def examples():
    return [(p.parent,json.loads(p.read_text(encoding='utf-8'))) for p in sorted(PROCESSED.glob('*/metadata.json'))]


def repca(example_id,pca_dim=None,progress=None):
    """只重做 PCA：读 data/reduced/<id>/features.npz 里的原始特征，覆盖 cluster_features / coords。

    特征提取慢、PCA 快，调维度时没必要重新提特征；不传 pca_dim 就沿用当前维度。
    返回最终使用的维度。
    """
    npz_path=REDUCED/example_id/'features.npz'
    if not npz_path.is_file(): raise ValueError(f'示例没有特征文件：{npz_path}')
    with np.load(npz_path,allow_pickle=False) as data:
        raw=data['features']; current=data['cluster_features'].shape[1]
    dims=min(pca_dim or current,len(raw)-1,raw.shape[1])
    if progress: progress(f'PCA：{raw.shape[0]} 个点，{raw.shape[1]} 维 → {dims} 维…')
    reduced=PCA(n_components=dims,svd_solver='full').fit_transform(raw)
    np.savez_compressed(npz_path,features=raw,cluster_features=reduced,coords=reduced[:,:2])
    meta_path=PROCESSED/example_id/'metadata.json'
    if meta_path.is_file():
        meta=json.loads(meta_path.read_text(encoding='utf-8'))
        meta['projection']=f'L2 normalization, PCA to {dims} dimensions; first 2 for display'
        meta_path.write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
    return dims

def cluster_sizes(labels):
    """按簇大小降序返回 [(簇编号, 张数)]，不含噪声 -1。"""
    values, counts = np.unique(np.asarray(labels), return_counts=True)
    pairs = [(int(v), int(c)) for v, c in zip(values, counts) if v != -1]
    return sorted(pairs, key=lambda item: (-item[1], item[0]))

def cluster(path,min_size=10,min_samples=5,progress=None,pca_dim=None,
            umap=False,umap_dim=10,umap_neighbors=30,random_state=42):
    # 数组在 data/reduced/<id>/features.npz，与 processed/<id>/ 同名对应
    with np.load(REDUCED/Path(path).name/'features.npz',allow_pickle=False) as data:
        x=data['cluster_features']; coords=data['coords']; raw=data['features']
    if umap:
        # PCA 只作为 UMAP 的输入（保留局部结构即可，50 维足够），真正的分隔交给 UMAP。
        base_dim=min(50,raw.shape[1]) if raw.shape[1]>umap_dim else raw.shape[1]
        x=PCA(n_components=base_dim,svd_solver='full',random_state=random_state).fit_transform(raw)
        if progress: progress(f'UMAP 嵌入：{len(x)} 个点，{base_dim} 维 → {umap_dim} 维（n_neighbors={umap_neighbors}，cosine）…')
        started=time.perf_counter()
        try:
            import umap as umap_lib
        except ImportError as exc:
            raise RuntimeError('未安装 umap-learn，请运行 pip install umap-learn') from exc
        options=dict(n_components=umap_dim,n_neighbors=umap_neighbors,min_dist=0.0,
                     metric='cosine',random_state=random_state)
        import inspect
        params=inspect.signature(umap_lib.UMAP.__init__).parameters
        # umap>=0.6：显式锁到 legacy 布局管线，保证跨版本结果可复现（否则未来默认值会变）
        if 'compatibility_layout' in params: options['compatibility_layout']=True
        # 固定随机种子时 UMAP 本就强制单线程，显式声明以免每次都弹那条 UserWarning
        if 'n_jobs' in params: options['n_jobs']=1
        x=umap_lib.UMAP(**options).fit_transform(x)
        # 显示用坐标：取前两维并归一化到 [0,1]，只影响散点图观感
        view=x[:,:2].astype(np.float64)
        span=view.max(axis=0)-view.min(axis=0)
        span[span==0]=1.0
        coords=(view-view.min(axis=0))/span
        if progress: progress(f'UMAP 完成，耗时 {fmt_seconds(time.perf_counter()-started)}；运行 HDBSCAN（mcs={min_size}, ms={min_samples}）…')
    elif pca_dim:
        if not 2<=pca_dim<=raw.shape[1]: raise ValueError(f'PCA 维度必须在 2 到 {raw.shape[1]} 之间。')
        x=PCA(n_components=pca_dim,svd_solver='full').fit_transform(raw)
        coords=x[:,:2]
    if not 2<=min_size<=len(x): raise ValueError('最小簇规模必须在 2 到图片数量之间。')
    if not 1<=min_samples<len(x): raise ValueError('min_samples 必须小于图片数量且至少为 1。')
    if progress and not umap:
        progress(f'读取特征：{len(x)} 个点 × {x.shape[1]} 维；运行 HDBSCAN（mcs={min_size}, ms={min_samples}）…')
    started=time.perf_counter()
    model=hdbscan.HDBSCAN(min_cluster_size=min_size,min_samples=min_samples,gen_min_span_tree=True,approx_min_span_tree=False).fit(x)
    if progress: progress(f'聚类完成，耗时 {fmt_seconds(time.perf_counter()-started)}；正在写出结果…')
    return model,coords
