import os, sys, json, base64, io
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS=None
G=os.path.expanduser('~/mnt/Gallery')
OUT=os.path.join(G,'04_WEBSITE PORTO/site/media'); os.makedirs(OUT,exist_ok=True)
K,N=int(sys.argv[1]),int(sys.argv[2])
lines=[l.rstrip('\n').split('\t') for l in open(os.path.join(G,'04_WEBSITE PORTO/_build/sel_rel.txt'))]
man=os.path.expanduser(f'~/work/media{K}.jsonl')
done=set()
if os.path.exists(man):
    for l in open(man):
        try: done.add(json.loads(l)['id'])
        except: pass
f=open(man,'a')
SIZES=[2200,1200,600]
def r(v):
    try: return float(v)
    except: return None
for i,(tid,rel) in enumerate(lines):
    if i%N!=K or tid in done: continue
    fp=os.path.join(G,rel)
    im=Image.open(fp); ex=im.getexif(); exi=ex.get_ifd(0x8769)
    meta={'make':str(ex.get(271,'')).strip(),'model':str(ex.get(272,'')).strip(),'lens':str(exi.get(42036,'')).strip(),
          'f':r(exi.get(33437)),'t':r(exi.get(33434)),'iso':exi.get(34855),'mm':r(exi.get(37386)),'dt':str(ex.get(306,''))}
    im.draft('RGB',(2400,2400)); im=ImageOps.exif_transpose(im).convert('RGB')
    if rel.startswith('PIONIR 2026'):
        im=im.crop((0,0,im.width,int(im.height*0.94)))
    W,H=im.size
    for s in SIZES:
        t=im.copy(); t.thumbnail((s,s),Image.LANCZOS)
        t.save(os.path.join(OUT,f'{tid}-{s}.webp'),'WEBP',quality=80 if s>600 else 72,method=4)
    q=im.copy(); q.thumbnail((24,24)); b=io.BytesIO(); q.save(b,'WEBP',quality=40)
    c=im.resize((1,1),Image.BILINEAR).getpixel((0,0))
    f.write(json.dumps({'id':tid,'rel':rel,'w':W,'h':H,'lqip':base64.b64encode(b.getvalue()).decode(),'color':'#%02x%02x%02x'%c,'exif':meta})+'\n'); f.flush()
