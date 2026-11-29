# Schneidet die Cockpit-Grafik (1670x942) in Teilstücke für die UI und entfernt die aufgedruckten Live-Werte.
# Aufruf: python3 tools/slice-cockpit.py art/monster-v8-cockpit.webp img/monster-v8
# Benötigt Pillow und numpy. Koordinaten in Bildpixeln, passend zu index.html (--x/--y/--w/--h).
import sys,numpy as np
from PIL import Image,ImageFilter
src,out=sys.argv[1],sys.argv[2]
im=np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
rng=np.random.default_rng(1)
def blank(x0,y0,x1,y1,pad=3):
    # zeilenweise zwischen den Randspalten interpolieren, leichtes Rauschen gegen Banding
    L=im[y0:y1,x0-pad:x0].mean(axis=1);R=im[y0:y1,x1:x1+pad].mean(axis=1)
    t=np.linspace(0,1,x1-x0)[None,:,None]
    fill=L[:,None,:]*(1-t)+R[:,None,:]*t
    # vertikal glätten
    T=im[y0-pad:y0,x0:x1].mean(axis=0);B=im[y1:y1+pad,x0:x1].mean(axis=0)
    s=np.linspace(0,1,y1-y0)[:,None,None]
    fill=.5*fill+.5*(T[None]*(1-s)+B[None]*s)
    im[y0:y1,x0:x1]=fill+rng.normal(0,2.2,fill.shape)
for b in [(770,446,864,491),(803,504,882,549),(1262,513,1347,547),(649,675,738,705),(1099,675,1186,705)]:blank(*b)
img=Image.fromarray(np.clip(im,0,255).astype(np.uint8))
img.save(out+'/bg.webp',quality=84,method=6)
boxes={'name':(140,18,560,98),'card':(175,222,528,580),'tach':(548,75,1135,660),'boost':(1148,222,1508,582),
       'start':(10,640,215,855),'switch':(215,632,308,838),'getriebe':(425,660,810,722),'auspuff':(875,660,1245,722),'gas':(1410,635,1625,850)}
for k,b in boxes.items():img.crop(b).save(f'{out}/{k}.webp',quality=88,method=6)
# Bremse: aus dem Gas-Knopf, Ring rot eingefärbt, Schrift in der Mitte entfernt
g=np.asarray(img.crop(boxes['gas'])).astype(np.float32);h,w=g.shape[:2];cx,cy=115,110
yy,xx=np.mgrid[0:h,0:w];r=np.hypot(xx-cx,yy-cy)
im=g  # blank() arbeitet auf im
blank(76,90,156,128)
g=im
hsv=np.asarray(Image.fromarray(np.clip(g,0,255).astype(np.uint8)).convert('HSV')).astype(np.int16)
warm=(hsv[...,0]>15)&(hsv[...,0]<50)&(hsv[...,1]>90)&(r>55)&(r<95)
hsv[...,0]=np.where(warm,(hsv[...,0]-38)%256,hsv[...,0])
Image.fromarray(hsv.astype(np.uint8),'HSV').convert('RGB').save(out+'/brake.webp',quality=88,method=6)
print('ok')
