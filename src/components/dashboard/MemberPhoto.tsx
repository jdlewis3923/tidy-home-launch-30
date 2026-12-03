import { useEffect, useRef, useState } from 'react';
import mobile0_webp from '@/assets/member/complete-lawn-480.webp.asset.json';
import mobile0_avif from '@/assets/member/complete-lawn-480.avif.asset.json';
import mobile1_webp from '@/assets/member/complete-cleaning-480.webp.asset.json';
import mobile1_avif from '@/assets/member/complete-cleaning-480.avif.asset.json';
import mobile2_webp from '@/assets/member/complete-car-480.webp.asset.json';
import mobile2_avif from '@/assets/member/complete-car-480.avif.asset.json';
import mobile3_webp from '@/assets/member/complete-bundle-480.webp.asset.json';
import mobile3_avif from '@/assets/member/complete-bundle-480.avif.asset.json';
import mobile4_webp from '@/assets/member/hero-lawn-480.webp.asset.json';
import mobile4_avif from '@/assets/member/hero-lawn-480.avif.asset.json';
import mobile5_webp from '@/assets/member/hero-cleaning-480.webp.asset.json';
import mobile5_avif from '@/assets/member/hero-cleaning-480.avif.asset.json';
import mobile6_webp from '@/assets/member/hero-car-480.webp.asset.json';
import mobile6_avif from '@/assets/member/hero-car-480.avif.asset.json';
import mobile7_webp from '@/assets/member/hero-bundle-480.webp.asset.json';
import mobile7_avif from '@/assets/member/hero-bundle-480.avif.asset.json';
import mobile8_webp from '@/assets/member/arrival-lawn-480.webp.asset.json';
import mobile8_avif from '@/assets/member/arrival-lawn-480.avif.asset.json';
import mobile9_webp from '@/assets/member/arrival-cleaning-480.webp.asset.json';
import mobile9_avif from '@/assets/member/arrival-cleaning-480.avif.asset.json';
import mobile10_webp from '@/assets/member/arrival-car-480.webp.asset.json';
import mobile10_avif from '@/assets/member/arrival-car-480.avif.asset.json';
import mobile11_webp from '@/assets/member/planner-480.webp.asset.json';
import mobile11_avif from '@/assets/member/planner-480.avif.asset.json';
import mobile12_webp from '@/assets/member/leisure-480.webp.asset.json';
import mobile12_avif from '@/assets/member/leisure-480.avif.asset.json';
import photo0_640_webp from '@/assets/member/complete-lawn-640.webp.asset.json';
import photo0_1600_webp from '@/assets/member/complete-lawn-1600.webp.asset.json';
import photo0_640_avif from '@/assets/member/complete-lawn-640.avif.asset.json';
import photo0_1600_avif from '@/assets/member/complete-lawn-1600.avif.asset.json';
import photo1_640_webp from '@/assets/member/complete-cleaning-640.webp.asset.json';
import photo1_1600_webp from '@/assets/member/complete-cleaning-1600.webp.asset.json';
import photo1_640_avif from '@/assets/member/complete-cleaning-640.avif.asset.json';
import photo1_1600_avif from '@/assets/member/complete-cleaning-1600.avif.asset.json';
import photo2_640_webp from '@/assets/member/complete-car-640.webp.asset.json';
import photo2_1600_webp from '@/assets/member/complete-car-1600.webp.asset.json';
import photo2_640_avif from '@/assets/member/complete-car-640.avif.asset.json';
import photo2_1600_avif from '@/assets/member/complete-car-1600.avif.asset.json';
import photo3_640_webp from '@/assets/member/complete-bundle-640.webp.asset.json';
import photo3_1600_webp from '@/assets/member/complete-bundle-1600.webp.asset.json';
import photo3_640_avif from '@/assets/member/complete-bundle-640.avif.asset.json';
import photo3_1600_avif from '@/assets/member/complete-bundle-1600.avif.asset.json';
import photo4_640_webp from '@/assets/member/hero-lawn-640.webp.asset.json';
import photo4_1600_webp from '@/assets/member/hero-lawn-1600.webp.asset.json';
import photo4_640_avif from '@/assets/member/hero-lawn-640.avif.asset.json';
import photo4_1600_avif from '@/assets/member/hero-lawn-1600.avif.asset.json';
import photo5_640_webp from '@/assets/member/hero-cleaning-640.webp.asset.json';
import photo5_1600_webp from '@/assets/member/hero-cleaning-1600.webp.asset.json';
import photo5_640_avif from '@/assets/member/hero-cleaning-640.avif.asset.json';
import photo5_1600_avif from '@/assets/member/hero-cleaning-1600.avif.asset.json';
import photo6_640_webp from '@/assets/member/hero-car-640.webp.asset.json';
import photo6_1600_webp from '@/assets/member/hero-car-1600.webp.asset.json';
import photo6_640_avif from '@/assets/member/hero-car-640.avif.asset.json';
import photo6_1600_avif from '@/assets/member/hero-car-1600.avif.asset.json';
import photo7_640_webp from '@/assets/member/hero-bundle-640.webp.asset.json';
import photo7_1600_webp from '@/assets/member/hero-bundle-1600.webp.asset.json';
import photo7_640_avif from '@/assets/member/hero-bundle-640.avif.asset.json';
import photo7_1600_avif from '@/assets/member/hero-bundle-1600.avif.asset.json';
import photo8_640_webp from '@/assets/member/arrival-lawn-640.webp.asset.json';
import photo8_1600_webp from '@/assets/member/arrival-lawn-1600.webp.asset.json';
import photo8_640_avif from '@/assets/member/arrival-lawn-640.avif.asset.json';
import photo8_1600_avif from '@/assets/member/arrival-lawn-1600.avif.asset.json';
import photo9_640_webp from '@/assets/member/arrival-cleaning-640.webp.asset.json';
import photo9_1600_webp from '@/assets/member/arrival-cleaning-1600.webp.asset.json';
import photo9_640_avif from '@/assets/member/arrival-cleaning-640.avif.asset.json';
import photo9_1600_avif from '@/assets/member/arrival-cleaning-1600.avif.asset.json';
import photo10_640_webp from '@/assets/member/arrival-car-640.webp.asset.json';
import photo10_1600_webp from '@/assets/member/arrival-car-1600.webp.asset.json';
import photo10_640_avif from '@/assets/member/arrival-car-640.avif.asset.json';
import photo10_1600_avif from '@/assets/member/arrival-car-1600.avif.asset.json';
import photo11_640_webp from '@/assets/member/planner-640.webp.asset.json';
import photo11_1600_webp from '@/assets/member/planner-1600.webp.asset.json';
import photo11_640_avif from '@/assets/member/planner-640.avif.asset.json';
import photo11_1600_avif from '@/assets/member/planner-1600.avif.asset.json';
import photo12_640_webp from '@/assets/member/leisure-640.webp.asset.json';
import photo12_1600_webp from '@/assets/member/leisure-1600.webp.asset.json';
import photo12_640_avif from '@/assets/member/leisure-640.avif.asset.json';
import photo12_1600_avif from '@/assets/member/leisure-1600.avif.asset.json';
import type { MemberPhotoTopic } from '@/lib/member-photo-selection';
const media: Record<MemberPhotoTopic, string[]> = {
 'complete-lawn': [photo0_640_webp.url,photo0_1600_webp.url,photo0_640_avif.url,photo0_1600_avif.url],
 'complete-cleaning': [photo1_640_webp.url,photo1_1600_webp.url,photo1_640_avif.url,photo1_1600_avif.url],
 'complete-car': [photo2_640_webp.url,photo2_1600_webp.url,photo2_640_avif.url,photo2_1600_avif.url],
 'complete-bundle': [photo3_640_webp.url,photo3_1600_webp.url,photo3_640_avif.url,photo3_1600_avif.url],
 'hero-lawn': [photo4_640_webp.url,photo4_1600_webp.url,photo4_640_avif.url,photo4_1600_avif.url],
 'hero-cleaning': [photo5_640_webp.url,photo5_1600_webp.url,photo5_640_avif.url,photo5_1600_avif.url],
 'hero-car': [photo6_640_webp.url,photo6_1600_webp.url,photo6_640_avif.url,photo6_1600_avif.url],
 'hero-bundle': [photo7_640_webp.url,photo7_1600_webp.url,photo7_640_avif.url,photo7_1600_avif.url],
 'arrival-lawn': [photo8_640_webp.url,photo8_1600_webp.url,photo8_640_avif.url,photo8_1600_avif.url],
 'arrival-cleaning': [photo9_640_webp.url,photo9_1600_webp.url,photo9_640_avif.url,photo9_1600_avif.url],
 'arrival-car': [photo10_640_webp.url,photo10_1600_webp.url,photo10_640_avif.url,photo10_1600_avif.url],
 'planner': [photo11_640_webp.url,photo11_1600_webp.url,photo11_640_avif.url,photo11_1600_avif.url],
 'leisure': [photo12_640_webp.url,photo12_1600_webp.url,photo12_640_avif.url,photo12_1600_avif.url],
};
const mobileMedia: Record<MemberPhotoTopic, [string,string]> = {
 'complete-lawn': [mobile0_webp.url,mobile0_avif.url],
 'complete-cleaning': [mobile1_webp.url,mobile1_avif.url],
 'complete-car': [mobile2_webp.url,mobile2_avif.url],
 'complete-bundle': [mobile3_webp.url,mobile3_avif.url],
 'hero-lawn': [mobile4_webp.url,mobile4_avif.url],
 'hero-cleaning': [mobile5_webp.url,mobile5_avif.url],
 'hero-car': [mobile6_webp.url,mobile6_avif.url],
 'hero-bundle': [mobile7_webp.url,mobile7_avif.url],
 'arrival-lawn': [mobile8_webp.url,mobile8_avif.url],
 'arrival-cleaning': [mobile9_webp.url,mobile9_avif.url],
 'arrival-car': [mobile10_webp.url,mobile10_avif.url],
 'planner': [mobile11_webp.url,mobile11_avif.url],
 'leisure': [mobile12_webp.url,mobile12_avif.url],
};
export default function MemberPhoto({ topic, hero = false, className = '', alt = '' }: { topic: MemberPhotoTopic; hero?: boolean; className?: string; alt?: string }) {
 const [small,large,avifSmall,avifLarge] = media[topic];
 const [mobileWebp,mobileAvif] = mobileMedia[topic];
 const ref = useRef<HTMLPictureElement>(null);
 const [visible,setVisible] = useState(hero);
 useEffect(() => {
  if(hero || !ref.current) return;
  if(!('IntersectionObserver' in window)) { setVisible(true); return; }
  const observer = new IntersectionObserver(entries => {
   if(entries.some(e => e.isIntersecting)) {setVisible(true);observer.disconnect();}
  }, {rootMargin:'150px'});
  observer.observe(ref.current);
  return () => observer.disconnect();
 }, [hero]);
 useEffect(() => {
  if(hero && window.matchMedia('(max-width:767px)').matches) { try { localStorage.setItem('tidy:hero-src', mobileAvif); } catch { /* storage blocked */ } }
 }, [hero, mobileAvif]);
 const sizes = hero ? '(max-width:767px) 100vw, (max-width:1440px) 100vw, 1440px' : '(max-width:767px) 100vw, 50vw';
 return <picture ref={ref} className={className}>
  {visible && <>
   <source media="(max-width:767px)" type="image/avif" srcSet={`${mobileAvif} 480w`} sizes="100vw"/>
   <source media="(max-width:767px)" type="image/webp" srcSet={`${mobileWebp} 480w`} sizes="100vw"/>
   <source type="image/avif" srcSet={`${avifSmall} 640w, ${avifLarge} 1600w`} sizes={sizes}/>
   <img src={small} srcSet={`${small} 640w, ${large} 1600w`} sizes={sizes} width={1600} height={900} alt={alt} loading={hero?'eager':'lazy'} fetchPriority={hero?'high':'auto'} decoding="async"/>
  </>}
 </picture>;
}
