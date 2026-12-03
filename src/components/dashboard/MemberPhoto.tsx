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
export default function MemberPhoto({ topic, hero = false, className = '', alt = '' }: { topic: MemberPhotoTopic; hero?: boolean; className?: string; alt?: string }) {
 const [small,large,avifSmall,avifLarge] = media[topic];
 return <picture className={className}><source type="image/avif" srcSet={`${avifSmall} 640w, ${avifLarge} 1600w`} sizes={hero ? '100vw' : '(max-width:767px) 100vw, 50vw'} /><img src={large} srcSet={`${small} 640w, ${large} 1600w`} sizes={hero ? '100vw' : '(max-width:767px) 100vw, 50vw'} width={1600} height={900} alt={alt} loading={hero?'eager':'lazy'} fetchPriority={hero?'high':'auto'} decoding="async" /></picture>;
}
