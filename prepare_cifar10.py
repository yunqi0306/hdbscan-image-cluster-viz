"""将已下载的官方 CIFAR-10 二进制包转换为 PNG，并创建固定 500 张子集。"""
from pathlib import Path
import hashlib, tarfile, json
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parent
DATA=ROOT/'examples'/'CIFAR-10'
NAMES=['airplane','automobile','bird','cat','deer','dog','frog','horse','ship','truck']

def prepare():
    archive=DATA/'cifar-10-binary.tar.gz'
    digest=hashlib.md5(archive.read_bytes()).hexdigest()
    if digest!='c32a1d4ab5d03f1284b67883e8d87530': raise ValueError('下载包 MD5 校验失败，请重新下载')
    counts=[0]*10; total=0
    with tarfile.open(archive,'r:gz') as tar:
        for batch in [f'data_batch_{i}.bin' for i in range(1,6)]+['test_batch.bin']:
            stream=tar.extractfile('cifar-10-batches-bin/'+batch)
            rows=np.frombuffer(stream.read(),dtype=np.uint8).reshape(-1,3073)
            assert len(rows)==10000
            split='test' if batch.startswith('test') else 'train'
            for i,row in enumerate(rows):
                label=int(row[0]); pixels=row[1:].reshape(3,32,32).transpose(1,2,0)
                name=f'{batch[:-4]}_{i:05d}.png'
                dest=DATA/'images'/split/NAMES[label]; dest.mkdir(parents=True,exist_ok=True)
                im=Image.fromarray(pixels); im.save(dest/name)
                if split=='train' and counts[label]<50:
                    subset=DATA/'demo_500'/NAMES[label]; subset.mkdir(parents=True,exist_ok=True)
                    im.save(subset/name); counts[label]+=1
                total+=1
            print(f'已转换 {total}/60000',flush=True)
    assert total==60000 and counts==[50]*10
    (DATA/'dataset_info.json').write_text(json.dumps({'source':'https://www.cs.toronto.edu/~kriz/cifar.html','md5':digest,'total':total,'train':50000,'test':10000,'demo_count':500,'demo_selection':'first 50 training samples per class in batch order','classes':NAMES},indent=2),encoding='utf-8')
    print('完成：60000 张原图及 500 张演示子集。')
if __name__=='__main__':prepare()
