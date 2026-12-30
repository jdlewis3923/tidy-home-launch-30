"""Personalized Tidy realtor welcome-home card (6x4 in @300dpi, 1800x1200).
usage: python3 make_card.py "Laurie Ann von Wald" "Coldwell Banker Pinecrest" vonwald out.png"""
import sys, qrcode
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf'
def font(size, w):
    f=ImageFont.truetype(F,size); f.set_variation_by_name(w); return f
name, brok, slug, out = sys.argv[1:5]
url=f'https://jointidy.co/founding?src=re-{slug}'
im=Image.open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'realtor-card-base.png')).convert('RGB'); d=ImageDraw.Draw(im)
BG=(198,235,250); NAVY=(11,31,58)
d.rectangle((66,515,900,620),fill=BG)
size=46
while font(size,'ExtraBold').getlength(name)>820 and size>30: size-=2
d.text((72,522),name,font=font(size,'ExtraBold'),fill=NAVY)
d.text((72,582),brok,font=font(28,'Regular'),fill=NAVY)
q=qrcode.QRCode(border=0,error_correction=qrcode.constants.ERROR_CORRECT_M); q.add_data(url); q.make(fit=True)
qi=q.make_image(fill_color=NAVY,back_color='white').convert('RGB').resize((232,232),Image.NEAREST)
d.rectangle((1430,790,1690,1045),fill='white'); im.paste(qi,(1444,800))
im.save(out, dpi=(300,300)); print(out, url)
