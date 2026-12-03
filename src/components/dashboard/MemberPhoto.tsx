import sleepSmall from '@/assets/member/sleeping-dog-640.webp.asset.json';
import sleepLarge from '@/assets/member/sleeping-dog-1600.webp.asset.json';
import sleepAvifSmall from '@/assets/member/sleeping-dog-640.avif.asset.json';
import sleepAvifLarge from '@/assets/member/sleeping-dog-1600.avif.asset.json';
import lawnSmall from '@/assets/member/lawn-dog-640.webp.asset.json';
import lawnLarge from '@/assets/member/lawn-dog-1600.webp.asset.json';
import lawnAvifSmall from '@/assets/member/lawn-dog-640.avif.asset.json';
import lawnAvifLarge from '@/assets/member/lawn-dog-1600.avif.asset.json';
import homeSmall from '@/assets/member/miami-home-640.webp.asset.json';
import homeLarge from '@/assets/member/miami-home-1600.webp.asset.json';
import homeAvifSmall from '@/assets/member/miami-home-640.avif.asset.json';
import homeAvifLarge from '@/assets/member/miami-home-1600.avif.asset.json';
import skySmall from '@/assets/member/miami-skyline-640.webp.asset.json';
import skyLarge from '@/assets/member/miami-skyline-1600.webp.asset.json';
import skyAvifSmall from '@/assets/member/miami-skyline-640.avif.asset.json';
import skyAvifLarge from '@/assets/member/miami-skyline-1600.avif.asset.json';
const media = {
 sleep: [sleepSmall.url,sleepLarge.url,sleepAvifSmall.url,sleepAvifLarge.url],
 lawn: [lawnSmall.url,lawnLarge.url,lawnAvifSmall.url,lawnAvifLarge.url],
 home: [homeSmall.url,homeLarge.url,homeAvifSmall.url,homeAvifLarge.url],
 skyline: [skySmall.url,skyLarge.url,skyAvifSmall.url,skyAvifLarge.url],
};
export default function MemberPhoto({ topic, hero = false, className = '', alt = '' }: { topic: keyof typeof media; hero?: boolean; className?: string; alt?: string }) {
 const [small,large,avifSmall,avifLarge] = media[topic];
 return <picture className={className}><source type="image/avif" srcSet={`${avifSmall} 640w, ${avifLarge} 1600w`} sizes={hero ? '100vw' : '(max-width:767px) 100vw, 50vw'} /><img src={large} srcSet={`${small} 640w, ${large} 1600w`} sizes={hero ? '100vw' : '(max-width:767px) 100vw, 50vw'} width={1600} height={topic==='lawn'||topic==='skyline'?900:1200} alt={alt} loading={hero?'eager':'lazy'} fetchPriority={hero?'high':'auto'} decoding="async" /></picture>;
}
