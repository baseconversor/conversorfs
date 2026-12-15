# Compara o decodificador com o Pillow usando blocos aleatórios (cobre todos os modos).
import struct, subprocess, numpy as np, io, sys, tempfile, os
from PIL import Image
rng = np.random.default_rng(1)
def dds(w,h,fourcc=None,dxgi=None,payload=b''):
    hdr = struct.pack('<4sIIIIIII44x', b'DDS ',124,0x1007,h,w,0,0,1)
    pf = struct.pack('<II4sIIIII',32,4,b'DX10' if dxgi else fourcc,0,0,0,0,0)
    d = hdr+pf+struct.pack('<IIIII',0x1000,0,0,0,0)
    if dxgi: d += struct.pack('<IIIII',dxgi,3,0,1,0)
    return d+payload
def bc7_blocks(n):
    a = rng.integers(0,256,(n,16),dtype=np.uint8)
    for i in range(n):
        m=i%8; a[i,0]=(int(a[i,0]) & (0xff<<(m+1)) & 0xff) | (1<<m)
    return a
def bc6_blocks(n):
    a = rng.integers(0,256,(n,16),dtype=np.uint8)
    modes=[0,1,2,6,10,14,18,22,26,30,3,7,11,15]
    for i in range(n):
        m=modes[i%14]; bits=2 if m<2 else 5
        a[i,0]=(int(a[i,0]) & ~((1<<bits)-1) & 0xff)|m
    return a
js = """require('%s/src/dds.js');require('%s/src/bptc.js');const fs=require('fs');
const F=globalThis.FSConv,u=new Uint8Array(fs.readFileSync(process.argv[1]));let out=F.decodeDDS(u).data;
const info=F.parseDDS(u);if(info.format.startsWith('BC6H')){const t=new Float32Array(48),h=v=>{const e=v>>10&31,m=v&1023,s=v&0x8000?-1:1;return e?s*(1024+m)*2**(e-25):s*m*2**-24};
for(let b=0;b<info.width*info.height/16;b++){F.bc6hBlock(u,info.dataOffset+b*16,t,info.format==='BC6HS',h);for(let i=0;i<16;i++){const x=(b%(info.width/4))*4+i%4,y=((b/(info.width/4))|0)*4+(i>>2);
for(let c=0;c<3;c++)out[(y*info.width+x)*4+c]=Math.min(255,Math.max(0,Math.floor(t[i*3+c]*255)));}}}
fs.writeFileSync(process.argv[2],out);"""
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); js=js.replace("%s",root,2)
W=H=256; N=(W//4)*(H//4); fail=0
cases=[('DXT1',b'DXT1',None,8),('DXT3',b'DXT3',None,16),('DXT5',b'DXT5',None,16),('ATI1',b'ATI1',None,8),('ATI2',b'ATI2',None,16),
 ('BC5_SNORM',None,84,16),('BC6H_UF16',None,95,16),('BC7',None,98,16),('RGBA8',None,28,None),('BGRA8',None,87,None),('BGRX8',None,88,None),('R8',None,61,None)]
for name,cc,dx,bb in cases:
    if name.startswith('BC7'): pl=bc7_blocks(N).tobytes()
    elif name.startswith('BC6'): pl=bc6_blocks(N).tobytes()
    elif bb: pl=rng.integers(0,256,N*bb,dtype=np.uint8).tobytes()
    else: pl=rng.integers(0,256,W*H*(1 if name=='R8' else 4),dtype=np.uint8).tobytes()
    d=dds(W,H,cc,dx,pl); t=tempfile.mkdtemp(); p=t+'/a.dds'; open(p,'wb').write(d)
    subprocess.run(['node','-e',js,p,t+'/o.raw'],check=True)
    ours=np.frombuffer(open(t+'/o.raw','rb').read(),np.uint8).reshape(H,W,4).astype(int)
    if name=='R8':
        ref=np.dstack([np.frombuffer(pl,np.uint8).reshape(H,W)]*3).astype(int)
        class im: mode='manual'
    elif name in ('BGRA8','BGRX8'):
        ref=np.frombuffer(pl,np.uint8).reshape(H,W,4)[...,[2,1,0,3]].astype(int)
        if name=='BGRX8': ref[...,3]=255
        class im: mode='manual'
    else:
        im=Image.open(io.BytesIO(d)); im.load(); ref=np.array(im).astype(int)
    if ref.ndim==2: ref=np.dstack([ref]*3)
    n=min(ref.shape[2],4); diff=np.abs(ours[...,:n]-ref[...,:n])
    if name=='BC5_SNORM': diff=diff[...,:2]
    assert diff.max()<=1, name
    print(f'{name:10s} mode={im.mode:5s} max={diff.max():3d} mean={diff.mean():.4f} pct>1={(diff>1).mean()*100:.3f}')