import { withCronCompletion } from '../_shared/cron-completion.ts';
import { loadAvailability } from '../_shared/service-availability.ts';
import { promoHoldReason, PROMO_GUARDED_CHANNELS } from '../_shared/promo-guard.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { Image } from 'https://deno.land/x/imagescript@1.2.15/mod.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { writeAlert } from '../_shared/alerts.ts';
import { renderTemplate, instagramVersion, etDate } from '../_shared/socialPlanner.ts';
import { loadLaunchConfig } from '../_shared/launch-config.ts';
import { logIntegrationEvent } from '../_shared/integration-log.ts';
import { sha256 } from '../_shared/social-publish-policy.ts';
import { linkedinPayload } from '../_shared/linkedin-contract.ts';
import { googleLocalPost, slotLabel } from '../_shared/social-slots.ts';
import { LINKEDIN_PAGE, matchLinkedinPublic } from '../_shared/linkedin-public.ts';
import { carouselSlideUrls, combinedHash, fbMultiPhotoPost, fbUnpublishedPhoto, igCarouselChild, igCarouselParent, linkedinDocumentPost, linkedinDocumentTitle, linkedinGatewayPath, linkedinPollPost, pollAsText, LINKEDIN_VERSION, STORED_PDF, type Poll } from '../_shared/social-formats.ts';
const LINKEDIN_GATEWAY='https://connector-gateway.lovable.dev/linkedin';
const GBP_GATEWAY='https://connector-gateway.lovable.dev/google_business_profile/my_business/v4';
const graph = 'https://graph.facebook.com/v19.0';
const json = (data: unknown, status=200) => new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const Body=z.object({action:z.enum(['publish','audit','dry_run','history','status','linkedin_test','linkedin_live_photo','linkedin_live_text','linkedin_enable','verify_formats']).default('publish'),post_id:z.string().uuid().optional()});
type Post={id:string;channel:string;caption:string;template_copy:string|null;image_url:string|null;image_hash:string|null;scheduled_for:string|null;post_number:number|null;media_kind?:string;format?:string|null;slides?:unknown;poll?:Poll|null;document_url?:string|null;is_test:boolean;external_post_id:string|null;posted_at:string|null;notes?:string|null};
Deno.serve(withCronCompletion(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 const cron=await isCronAuthorized(req); const auth=cron?null:await requireServiceOrAdmin(req);
 if(!cron && auth && !auth.ok)return json({error:auth.error},auth.status);
 const parsed=Body.safeParse(await req.json().catch(()=>({})));
 if(!parsed.success)return json({error:'Invalid request'},400);
 const {action,post_id}=parsed.data;
 if(cron && action!=='publish' && action!=='verify_formats')return json({error:'Admin required'},403);
 const url=Deno.env.get('SUPABASE_URL');const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!key)return json({error:'Publishing configuration missing'},500);
 const sb=createClient(url,key,{auth:{persistSession:false}});
 const vault=async(name:string)=>{const {data,error}=await sb.rpc('admin_get_meta_secret',{_name:name});if(error)throw new Error(error.message);return data as string|null;};
  const image=async(u:string|null)=>{
   if(!u)throw new Error('missing_image');
   // Only our public social bucket; never fetch arbitrary client URLs or redirects.
   if(!u.startsWith(`${url}/storage/v1/object/public/social-images/`) && !/^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+$/.test(u) && !/^https:\/\/jointidy\.co\/social\/[a-z0-9-]+\/[a-zA-Z0-9._-]+\.(?:png|jpe?g)$/.test(u))throw new Error('Image must be uploaded to the social calendar');
   const r=await fetch(u,{redirect:'error'});if(!r.ok)throw new Error(`Image unavailable [${r.status}]`);
   const bytes=await r.arrayBuffer();if(bytes.byteLength>15*1024*1024)throw new Error('Image too large');
   if(!(r.headers.get('content-type')??'').startsWith('image/'))throw new Error('Not an image');
   return {hash:await sha256(bytes),type:r.headers.get('content-type'),bytes};
  };
  // Instagram needs a JPEG. Convert the locked PNG at publish time: sRGB, quality 90,
  // 1080x1350 portrait or 1080x1080 square to match the card. The original PNG stays
  // on the post and is still what Facebook publishes.
  const instagramJpeg=async(bytes:ArrayBuffer)=>{
   const img=await Image.decode(new Uint8Array(bytes));
   const portrait=img.height>img.width;
   const w=1080,h=portrait?1350:1080;
   img.resize(w,h);
   const jpeg=await img.encodeJPEG(90);
   const hash=await sha256(jpeg.buffer.slice(jpeg.byteOffset,jpeg.byteOffset+jpeg.byteLength) as ArrayBuffer);
   const path=`derived/ig-${hash}.jpg`;
   const {error:upError}=await sb.storage.from('social-images').upload(path,jpeg,{contentType:'image/jpeg',upsert:true});
   if(upError)throw upError;
   const {data:pub}=sb.storage.from('social-images').getPublicUrl(path);
   return {url:pub.publicUrl,hash,type:'image/jpeg'};
  };
 const api=async(path:string,token:string,body?:Record<string,string>)=>{
  const response=await fetch(`${graph}/${path}`,body?{method:'POST',body:new URLSearchParams({...body,access_token:token})}:{headers:{Authorization:`Bearer ${token}`}});
  if(!response.ok)throw new Error(`Meta [${response.status}]: ${await response.text()}`);
  const result=await response.json();if(result.error)throw new Error(`Meta: ${JSON.stringify(result.error)}`);return result;
 };
 // Instagram prepares each image before it can be published; an image that is not ready in time is held, never guessed.
 const igReady=async(id:string,token:string)=>{
  for(let attempt=0;attempt<12;attempt++){
   const state=await api(`${id}?fields=status_code`,token);
   if(state.status_code==='FINISHED')return;if(state.status_code==='ERROR')throw new Error('Instagram image processing failed');
   await new Promise(resolve=>setTimeout(resolve,2000));
  }
  throw new Error('Instagram image not ready; held for manual review');
 };
 const pdf=async(u:string|null|undefined)=>{
  if(!u||!STORED_PDF.test(u))throw new Error('Document must be a stored PDF');
  const r=await fetch(u,{redirect:'error'});if(!r.ok)throw new Error(`Document unavailable [${r.status}]`);
  if(!(r.headers.get('content-type')??'').startsWith('application/pdf'))throw new Error('Not a PDF');
  const bytes=await r.arrayBuffer();if(bytes.byteLength>50*1024*1024)throw new Error('Document too large');return bytes;
 };
 // LinkedIn polls and documents need the LinkedIn connection plus the page to post as (app_settings.linkedin_api_author). Null means not connected.
 const linkedinApi=async()=>{
  const lov=Deno.env.get('LOVABLE_API_KEY'),conn=Deno.env.get('LINKEDIN_API_KEY');
  const {data}=await sb.from('app_settings').select('value').eq('key','linkedin_api_author').maybeSingle();
  const author=typeof data?.value==='string'?data.value:'';
  if(!lov||!conn||!/^urn:li:(organization|person):[A-Za-z0-9_-]+$/.test(author))return null;
  const call=async(path:string,init:RequestInit)=>{
   const r=await fetch(`${LINKEDIN_GATEWAY}/${path}`,{...init,headers:{Authorization:`Bearer ${lov}`,'X-Connection-Api-Key':conn,'LinkedIn-Version':LINKEDIN_VERSION,'X-Restli-Protocol-Version':'2.0.0',...(init.headers as Record<string,string>|undefined??{})}});
   const text=await r.text();if(!r.ok)throw new Error(`LinkedIn [${r.status}]: ${text.slice(0,600)}`);
   let body:Record<string,unknown>={};try{body=text?JSON.parse(text):{};}catch{/* empty or non-JSON success */}
   return {headers:r.headers,body};
  };
  return {author,call};
 };
 const cfg=await loadLaunchConfig(sb);
 const render=(p:Post)=>renderTemplate(p.template_copy??p.caption,{launch:cfg.cleaning?.first_visit_date??null,conversion:cfg.cleaning?.conversion_date??null,carLaunch:cfg.car?.first_visit_date??null,hangerDrop1:(cfg.global?.hanger_drops??[]).map(d=>d.start).sort()[0]??null,datesPublic:cfg.global?.start_date_public===true},etDate(p.scheduled_for??new Date().toISOString()));
 const platforms=(c:string)=>c==='meta_combined'?['facebook','instagram']:[c];
  try{
   if(action==='status'){
    const {data:control}=await sb.from('linkedin_publishing_control').select('enabled').eq('id',true).maybeSingle();
    return json({linkedin_configured:!!Deno.env.get('LINKEDIN_ZAP_WEBHOOK_URL'),linkedin_enabled:control?.enabled??false});
   }
   if(action==='linkedin_enable'){
    const {error}=await sb.rpc('linkedin_enable_calendar');if(error)throw error;
    return json({linkedin_enabled:true});
   }
   if(action==='linkedin_test'){
    const hook=Deno.env.get('LINKEDIN_ZAP_WEBHOOK_URL');if(!hook)return json({error:'LINKEDIN_ZAP_WEBHOOK_URL not set'},400);
    const {data:img,error:imageError}=await sb.from('social_launch_posts').select('image_url').not('image_url','is',null).eq('is_test',false).is('archived_at',null).order('scheduled_for',{nullsFirst:false}).limit(1).maybeSingle();
    if(imageError)throw imageError;
    if(!img?.image_url)return json({error:'No social-library image available; test not sent'},409);
    await image(img.image_url);
    const payload={caption:'Test post from Tidy, please ignore',image_url:img.image_url,post_id:'test'};
    const r=await fetch(hook,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    return json({zapier_status:r.status,zapier_body:(await r.text()).slice(0,300),sent:payload});
   }
   if(action==='history'){
   const token=await vault('meta_fb_page_access_token');const fb=await vault('meta_fb_page_id');const ig=await vault('meta_ig_user_id');
   if(!token) return json({error:'Meta connection unavailable'},409);
   const result:Record<string,unknown>={};
   if(fb)try{result.facebook=await api(`${fb}/published_posts?fields=id,message,created_time,attachments{media,url,subattachments}&since=${Math.floor(Date.now()/1000)-90*86400}&limit=100`,token);}catch(e){result.facebook_error=String(e);}
   if(ig)try{result.instagram=await api(`${ig}/media?fields=id,caption,media_url,timestamp,permalink&limit=100`,token);}catch(e){result.instagram_error=String(e);}
   for(const platform of ['facebook','instagram']){
    const entries=(result[platform] as {data?:Array<{id:string;message?:string;caption?:string;created_time?:string;timestamp?:string}>})?.data??[];
    for(const entry of entries){
     const caption=entry.message??entry.caption??''; const at=entry.created_time??entry.timestamp;
     if(!at||!caption||Date.parse(at)<Date.now()-90*86400000)continue;
     const {data:h,error:hashError}=await sb.rpc('social_caption_hash',{_c:caption});if(hashError)throw hashError;
     const {error:historyError}=await sb.from('social_external_history').upsert({platform,platform_post_id:entry.id,posted_at:at,caption,content_hash:h},{onConflict:'platform,platform_post_id'});if(historyError)throw historyError;
    }
   }
   return json(result);
  }
  if(action==='audit'){
   const {data:rows,error}=await sb.from('social_launch_posts').select('*').is('archived_at',null).eq('is_test',false).order('scheduled_for');if(error)throw error;
   const results=[];
    for(const p of (rows??[]) as Post[]){
     try{
      if(p.channel==='linkedin' && p.media_kind==='text'){await sb.from('social_launch_posts').update({image_flag:null}).eq('id',p.id);results.push({id:p.id,text_only:true,flag:null});continue;}
      const im=await image(p.image_url);let flag:string|null=null;
      // PNG cards are fine: Instagram gets an auto-converted JPEG at publish time.
      const {error:hashError}=await sb.from('social_launch_posts').update({image_hash:im.hash,image_flag:flag}).eq('id',p.id);if(hashError)throw hashError;
     if(p.external_post_id){
      for(const platform of platforms(p.channel)){
       const aliases=platform==='facebook'?'(?:fb|facebook)': '(?:ig|instagram)';const match=p.external_post_id.match(new RegExp(`${aliases}:([^ ]+)`));
       if(!match)continue;
    const caption=platform==='instagram'&&p.channel==='meta_combined'?instagramVersion(render(p)):render(p);
       const {data:h}=await sb.rpc('social_caption_hash',{_c:caption});
       const {error:backfillError}=await sb.from('social_publish_ledger').upsert({post_id:p.id,platform,scheduled_for:p.scheduled_for,caption,content_hash:h,image_url:p.image_url,image_hash:im.hash,state:'posted',platform_post_id:match[1],confirmed_at:p.posted_at,created_at:p.posted_at,is_test:false},{onConflict:'post_id,platform',ignoreDuplicates:true});if(backfillError)throw backfillError;
      }
     }
     const {data:prior}=await sb.from('social_publish_ledger').select('platform').eq('image_hash',im.hash).eq('is_test',false).neq('post_id',p.id).gte('created_at',new Date(Date.now()-90*86400000).toISOString());
     if(prior?.some(h=>platforms(p.channel).includes(h.platform)))flag='Image already posted on this platform within 90 days';
     const {data:external}=await sb.from('social_external_history').select('platform,content_hash,image_hash').in('platform',platforms(p.channel)).gte('posted_at',new Date(Date.now()-90*86400000).toISOString());
     for(const platform of platforms(p.channel)){
      const {data:h}=await sb.rpc('social_caption_hash',{_c:platform==='instagram'&&p.channel==='meta_combined'?instagramVersion(render(p)):render(p)});
      if(external?.some(e=>e.platform===platform&&(e.content_hash===h||e.image_hash===im.hash)))flag='Caption or image already posted on this platform within 90 days';
     }
     if(!p.posted_at)await sb.from('social_launch_posts').update({image_flag:flag}).eq('id',p.id);
     results.push({id:p.id,hash:im.hash,flag});
    }catch(e){const message=String(e);await sb.from('social_launch_posts').update({image_flag:message}).eq('id',p.id);results.push({id:p.id,error:message});}
   }
   return json({results});
  }
  if(action==='dry_run'){
   // Clone three real preview cards into isolated test rows. No provider calls.
   const {data:source,error}=await sb.from('social_launch_posts').select('*').is('archived_at',null).eq('is_test',false).eq('channel','meta_combined').eq('status','scheduled').gte('scheduled_for',new Date().toISOString()).order('scheduled_for').limit(3);if(error)throw error;
   if(source?.length!==3)return json({error:'Three upcoming cards required'},409);
   const timeline=[];const run=crypto.randomUUID();const start=Date.now();
   for(let n=0;n<4;n++){
    const original=source[n===3?0:n] as Post; const im=await image(original.image_url);const at=new Date(start+n*600000).toISOString();const caption=render(original);
    const {data:p,error:insertError}=await sb.from('social_launch_posts').insert({channel:'facebook',post_number:n+1,caption,template_copy:caption,image_url:original.image_url,image_hash:im.hash,scheduled_for:at,status:'scheduled',is_test:true,theme:`dry-run:${run}`}).select('id').single();if(insertError)throw insertError;
    const {data:r,error:reserveError}=await sb.rpc('social_reserve_publish',{_id:p.id,_platform:'facebook',_caption:caption,_image_hash:im.hash,_dry_run:true,_at:at});if(reserveError)throw reserveError;
    timeline.push({post_id:p.id,source_id:original.id,scheduled_for:at,caption,image_url:original.image_url,result:r});
    if(n<3)await sb.from('social_launch_posts').update({status:'posted'}).eq('id',p.id);
   }
   return json({run,timeline,no_provider_calls:true});
  }
  if(action==='verify_formats'){
   // Checks a carousel, document or poll against the real services and publishes nothing: Instagram containers are never
   // published and expire, Facebook uploads are hidden and removed again, LinkedIn only opens an upload.
   if(!post_id)return json({error:'post_id required'},400);
   const {data:row,error:rowError}=await sb.from('social_launch_posts').select('*').eq('id',post_id).maybeSingle();if(rowError)throw rowError;
   if(!row)return json({error:'Post not found'},404);
   const p=row as Post;const out:Record<string,unknown>={post_id,channel:p.channel,format:p.format,published:false};
   if(p.channel==='meta_combined'&&p.format==='carousel'){
    const slides=carouselSlideUrls(p.slides);
    for(const u of slides){const s=await image(u);if(s.type!=='image/jpeg')throw new Error('Carousel slides must be JPEG');}
    const token=await vault('meta_fb_page_access_token'),fb=await vault('meta_fb_page_id'),ig=await vault('meta_ig_user_id');
    if(!token||!fb||!ig)return json({error:'Meta connection unavailable'},409);
    try{
     const kids:string[]=[];for(const u of slides){const c=await api(`${ig}/media`,token,igCarouselChild(u));await igReady(c.id,token);kids.push(c.id);}
     const parent=await api(`${ig}/media`,token,igCarouselParent(kids,instagramVersion(render(p))));await igReady(parent.id,token);
     out.instagram={slides:kids.length,container_ready:true};
    }catch(e){out.instagram={error:String(e)};}
    const ids:string[]=[];let hidden:string|null=null;
    try{
     for(const u of slides){const ph=await api(`${fb}/photos`,token,fbUnpublishedPhoto(u,true));ids.push(ph.id);}
     const made=await api(`${fb}/feed`,token,fbMultiPhotoPost(ids,render(p),false));hidden=made.id;
     out.facebook={slides:ids.length,hidden_post_built:!!hidden};
    }catch(e){out.facebook={slides_uploaded:ids.length,error:String(e)};}
    const remove=async(id:string)=>(await fetch(`${graph}/${id}`,{method:'DELETE',headers:{Authorization:`Bearer ${token}`}})).ok;
    let removed=0;if(hidden&&await remove(hidden))removed++;for(const id of ids)if(await remove(id))removed++;
    out.facebook_cleanup={removed,of:ids.length+(hidden?1:0)};
   }else if(p.channel==='linkedin'&&(p.format==='document'||p.format==='poll')){
    const li=await linkedinApi();
    if(!li)out.linkedin='not_connected';
    else try{
     const me=await li.call('v2/userinfo',{method:'GET'});out.linkedin={connected_as:me.body.name??null,posts_as:li.author};
     if(p.format==='document'){
      await pdf(p.document_url);
      const init=await li.call('rest/documents?action=initializeUpload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initializeUploadRequest:{owner:li.author}})});
      out.linkedin_document_upload_opened=!!(init.body.value as {uploadUrl?:string}|undefined)?.uploadUrl;
     }else if(p.poll)linkedinPollPost(li.author,render(p),p.poll);
    }catch(e){out.linkedin_error=String(e);}
   }else out.note='This format uses the single-image or text path';
   return json(out);
  }
  const liveKind=action==='linkedin_live_photo'?'photo':action==='linkedin_live_text'?'text':null;
  const results=[];
  // Up to three due posts per run, one at a time, so two channels due in the same few minutes both go out.
  // Owner rule (Jan 1 2027): sales posts wait until their service's promotions switch is on (service_availability).
  const availability=await loadAvailability();
  for(let round=0;round<3;round++){
  const {data:posts,error}=liveKind?await sb.rpc('linkedin_prepare_live_test',{_kind:liveKind}):await sb.rpc('claim_due_social_posts',{_limit:1,_only:post_id??null});if(error)throw error;
  if(!posts?.length)break;
   for(const p of (posts??[]) as Post[]){
    try{
     if(p.channel==='nextdoor')continue; // manual-only; never auto-posted
     const hold=PROMO_GUARDED_CHANNELS.includes(p.channel)?promoHoldReason(render(p),availability):null;
     if(hold){await sb.from('social_launch_posts').update({status:'draft',waiting_reason:hold}).eq('id',p.id).eq('status','posting');results.push({id:p.id,held:hold});continue;}
     const textOnly=p.channel==='linkedin' && p.media_kind==='text';
     const carousel=['meta_combined','facebook','instagram'].includes(p.channel)&&p.format==='carousel'?carouselSlideUrls(p.slides):null;
     const li=p.channel==='linkedin'&&(p.format==='document'||p.format==='poll')?await linkedinApi():null;
     if(p.channel==='linkedin'&&p.format==='document'&&!li)throw new Error('LinkedIn is not connected for document posts; this post was held, not sent');
     let im:{hash:string;type:string|null;bytes:ArrayBuffer};
     if(carousel){
      const parts:string[]=[];for(const u of carousel){const s=await image(u);if(s.type!=='image/jpeg')throw new Error('Carousel slides must be JPEG');parts.push(s.hash);}
      im={hash:await combinedHash(parts),type:'image/jpeg',bytes:new ArrayBuffer(0)};
     }else im=textOnly?{hash:'',type:null,bytes:new ArrayBuffer(0)}:await image(p.image_url);
     const firstImage=carousel?carousel[0]:p.image_url??'';
     const base=render(p);if(/\{(?:LAUNCH|CONVERT)\}/.test(base))throw new Error('Launch date missing');
     // A poll without the LinkedIn connection goes out as a text post: the same caption followed by the options.
     const caption=p.format==='poll'&&p.poll&&!li?pollAsText(base,p.poll):base;
     const targets=platforms(p.channel);
     const needsMeta=targets.some(t=>t==='facebook'||t==='instagram');
     const token=needsMeta?await vault('meta_fb_page_access_token'):null;
     if(needsMeta&&!token)throw new Error('Meta connection unavailable');
     const linkedinHook=targets.includes('linkedin')?Deno.env.get('LINKEDIN_ZAP_WEBHOOK_URL'):null;
     if(targets.includes('linkedin')&&!linkedinHook)throw new Error('LinkedIn webhook not configured');
     // Preflight every destination before publishing either one.
     const fb=targets.includes('facebook')?await vault('meta_fb_page_id'):null;
     const ig=targets.includes('instagram')?await vault('meta_ig_user_id'):null;
     if(targets.includes('facebook')&&!fb)throw new Error('Facebook page missing');
     if(targets.includes('instagram')&&!ig)throw new Error('Instagram account missing');
     // Instagram publishes a JPEG derived from the locked image; Facebook keeps the original.
     const igImage=targets.includes('instagram')?(im.type==='image/jpeg'?{url:firstImage,hash:im.hash}:await instagramJpeg(im.bytes)):null;
     let linkedinImage={url:p.image_url??'',hash:im.hash};
     if(p.channel==='linkedin'&&!textOnly&&im.type!=='image/jpeg'){
      const img=await Image.decode(new Uint8Array(im.bytes));const jpg=await img.encodeJPEG(90);
      const hash=await sha256(jpg.buffer.slice(jpg.byteOffset,jpg.byteOffset+jpg.byteLength) as ArrayBuffer);
      const path=`derived/linkedin-${hash}.jpg`;const {error:uploadError}=await sb.storage.from('social-images').upload(path,jpg,{contentType:'image/jpeg',upsert:true});if(uploadError)throw uploadError;
      linkedinImage={url:sb.storage.from('social-images').getPublicUrl(path).data.publicUrl,hash};
     }
     for(const platform of targets){
      const copy=platform==='instagram'&&p.channel==='meta_combined'?instagramVersion(caption):caption; // an Instagram-only post keeps its own caption
      const platformImage=platform==='instagram'?igImage:platform==='linkedin'?linkedinImage:{url:firstImage,hash:im.hash};
      if(!platformImage)throw new Error('Platform image missing');
      const {data:r,error:reserveError}=await sb.rpc('social_reserve_publish',{_id:p.id,_platform:platform,_caption:copy,_image_hash:platformImage.hash,_image_url:platformImage.url});if(reserveError)throw reserveError;
      const reservation=r as {ok:boolean;reason?:string;ledger_id:string;image_url:string;caption:string};
      if(!reservation.ok)throw new Error(reservation.reason??'Blocked');
      let id:string|undefined;
      try{
       if(platform==='facebook'){
        if(!token)throw new Error('Meta token missing');
        if(carousel){
         // Each slide is uploaded hidden, then one post attaches them in order.
         const ids:string[]=[];for(const u of carousel){const ph=await api(`${fb}/photos`,token,fbUnpublishedPhoto(u));if(!ph.id)throw new Error('Facebook slide upload failed');ids.push(ph.id);}
         const response=await api(`${fb}/feed`,token,fbMultiPhotoPost(ids,reservation.caption));id=response.id;
        }else{const response=await api(`${fb}/photos`,token,{url:reservation.image_url,caption:reservation.caption});id=response.post_id??response.id;}
       }else if(platform==='google_business'){
        // Google Business Profile: one photo update with the post's button, through the owner's connection.
        const lov=Deno.env.get('LOVABLE_API_KEY'),conn=Deno.env.get('GOOGLE_BUSINESS_PROFILE_API_KEY');
        const {data:loc}=await sb.from('app_settings').select('value').eq('key','google_business_location').maybeSingle();
        const location=typeof loc?.value==='string'?loc.value:'';
        if(!lov||!conn||!/^accounts\/\d+\/locations\/\d+$/.test(location))throw new Error('Google Business Profile is not connected; this post was held, not sent');
        const r=await fetch(`${GBP_GATEWAY}/${location}/localPosts`,{method:'POST',headers:{Authorization:`Bearer ${lov}`,'X-Connection-Api-Key':conn,'Content-Type':'application/json'},body:JSON.stringify(googleLocalPost(reservation.caption,reservation.image_url,p.notes))});
        const text=await r.text();if(!r.ok)throw new Error(`Google Business Profile [${r.status}]: ${text.slice(0,600)}`);
        const made=JSON.parse(text) as {name?:string};id=made.name?.split('/').pop();
        await logIntegrationEvent({source:'internal',event:'google_business_publish',status:'success'});
       }else if(platform==='linkedin'){
        if(li){
         let content:unknown;
         if(p.format==='poll'&&p.poll)content=linkedinPollPost(li.author,reservation.caption,p.poll);
         else{
          const bytes=await pdf(p.document_url);
          const init=await li.call('rest/documents?action=initializeUpload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initializeUploadRequest:{owner:li.author}})});
          const slot=init.body.value as {uploadUrl?:string;document?:string}|undefined;if(!slot?.uploadUrl||!slot.document)throw new Error('LinkedIn did not open a document upload');
          await li.call(linkedinGatewayPath(slot.uploadUrl),{method:'PUT',headers:{'Content-Type':'application/pdf'},body:bytes});
          content=linkedinDocumentPost(li.author,reservation.caption,slot.document,linkedinDocumentTitle(p.slides));
         }
         const made=await li.call('rest/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(content)});
         const urn=made.headers.get('x-restli-id')??made.headers.get('x-linkedin-id')??(typeof made.body.id==='string'?made.body.id:null);
         if(!urn)throw new Error('LinkedIn did not return a post ID');id=urn;
         const {data:receipt,error:receiptError}=await sb.from('social_delivery_tokens').insert({ledger_id:reservation.ledger_id}).select('token').single();if(receiptError)throw receiptError;
         const {error:confirmError}=await sb.rpc('linkedin_confirm_receipt',{_post:p.id,_token:receipt.token,_urn:urn,_url:`https://www.linkedin.com/feed/update/${urn}`});if(confirmError)throw confirmError;
         await logIntegrationEvent({source:'internal',event:'linkedin_api_publish',status:'success'});
         continue;
        }
        if(!linkedinHook)throw new Error('LinkedIn hook missing');
        const {data:receipt,error:receiptError}=await sb.from('social_delivery_tokens').insert({ledger_id:reservation.ledger_id}).select('token').single();if(receiptError)throw receiptError;
        const callbackUrl=`${url}/functions/v1/linkedin-delivery?receipt=${receipt.token}`;
        const response=await fetch(linkedinHook,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(linkedinPayload(reservation.caption,p.id,callbackUrl,textOnly?undefined:reservation.image_url))});
        const responseBody=(await response.text()).slice(0,4000);
        const {error:recordError}=await sb.from('social_publish_ledger').update({webhook_status:response.status,webhook_response:responseBody,webhook_accepted_at:response.ok?new Date().toISOString():null,error:response.ok?null:`Zapier [${response.status}]: ${responseBody}`}).eq('id',reservation.ledger_id);if(recordError)throw recordError;
        await logIntegrationEvent({source:'zapier',event:'linkedin_social_publish',status:response.ok?'success':'error',error_message:response.ok?null:`[${response.status}]: ${responseBody}`});
        if(!response.ok)throw new Error(`LinkedIn webhook [${response.status}]: ${responseBody}`);
        // A hook acceptance is not a LinkedIn post confirmation. Callback owns confirmation.
        continue;
       }else{
        if(!token)throw new Error('Meta token missing');
        let container:{id?:string};
        if(carousel){
         const kids:string[]=[];for(const u of carousel){const c=await api(`${ig}/media`,token,igCarouselChild(u));if(!c.id)throw new Error('Instagram slide missing');await igReady(c.id,token);kids.push(c.id);}
         container=await api(`${ig}/media`,token,igCarouselParent(kids,reservation.caption));
        }else container=await api(`${ig}/media`,token,{image_url:reservation.image_url,caption:reservation.caption});
        if(!container.id)throw new Error('Instagram container missing');
        await igReady(container.id,token);
        const response=await api(`${ig}/media_publish`,token,{creation_id:container.id});id=response.id;
       }
       if(!id)throw new Error('Platform did not return a post ID');
       const {error:confirmError}=await sb.rpc('social_confirm_publish',{_ledger:reservation.ledger_id,_platform_id:id});if(confirmError)throw confirmError;
      }catch(e){await sb.from('social_publish_ledger').update(id?{state:'posted',platform_post_id:id,confirmed_at:new Date().toISOString(),error:String(e)}:{state:'posting',error:`Uncertain provider result; never retry automatically: ${String(e)}`}).eq('id',reservation.ledger_id).is('platform_post_id',null);throw e;}
     }
    if(p.channel!=='linkedin')await sb.from('social_launch_posts').update({status:'posted',publish_error:null}).eq('id',p.id);results.push({id:p.id,ok:true,...(p.channel==='linkedin'?{awaiting_linkedin_confirmation:true}:{})});
   }catch(e){const message=String(e);await sb.from('social_launch_posts').update({status:'blocked',publish_error:message}).eq('id',p.id);
    await writeAlert(sb as never,{level:'action',category:'operations',tier:'digest',title:'Social post blocked',body:message,action_url:'/admin/social',action_label:'Open social calendar',dedupe_key:`social_blocked:${p.id}`,context:{post_id:p.id}});results.push({id:p.id,ok:false,error:message});
   }
  }
  if(liveKind||post_id)break;
  }
  // LinkedIn accepted a post but sent no confirmation: look for it on the public Tidy page and confirm only an exact find.
  if(!liveKind&&!post_id){
   try{
    const {data:open}=await sb.from('social_publish_ledger').select('post_id,caption,webhook_accepted_at').eq('platform','linkedin').eq('is_test',false).is('platform_post_id',null).not('webhook_accepted_at','is',null).gte('webhook_accepted_at',new Date(Date.now()-14*86400000).toISOString()).lte('webhook_accepted_at',new Date(Date.now()-3*60000).toISOString());
    const sent=((open??[]) as Array<{post_id:string;caption:string;webhook_accepted_at:string}>).map(o=>({post_id:o.post_id,caption:o.caption,sent_at:o.webhook_accepted_at}));
    if(sent.length){
     const r=await fetch(LINKEDIN_PAGE,{headers:{'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36','Accept-Language':'en-US,en;q=0.9'}});
     if(r.ok){
      for(const f of matchLinkedinPublic(await r.text(),sent)){
       const {data:done,error:confirmError}=await sb.rpc('linkedin_confirm_public',{_post:f.post_id,_urn:f.urn,_url:f.url});
       if(confirmError)console.error('linkedin_confirm_public',confirmError.message);
       else if(done){await logIntegrationEvent({source:'internal',event:'linkedin_public_verified',status:'success'});results.push({id:f.post_id,ok:true,linkedin_confirmed_from_page:f.url});}
      }
     }else await logIntegrationEvent({source:'internal',event:'linkedin_public_check',status:'error',error_message:`LinkedIn page [${r.status}]`});
    }
   }catch(e){console.error('linkedin public check',String(e));}
  }
  // Missed-slot check: anything 30 minutes past its slot and not out goes to Admin Health and the 9 AM / 9 PM digest.
  if(!liveKind&&!post_id){
   const {data:late,error:lateError}=await sb.rpc('social_overdue_slots');
   if(lateError)console.error('social_overdue_slots',lateError.message);
   for(const s of (late??[]) as Array<{id:string;channel:string;scheduled_for:string;reason:string;title:string|null}>){
    await writeAlert(sb as never,{level:'action',category:'operations',tier:'digest',title:`Social slot missed: ${slotLabel(s.channel,s.scheduled_for)}`,body:s.reason,action_url:'/admin/health',action_label:'Open health',dedupe_key:`social_slot_missed:${s.id}`,context:{post_id:s.id,channel:s.channel}});
   }
  }
  return json({results});
 }catch(e){return json({error:e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)},500);}
}));
