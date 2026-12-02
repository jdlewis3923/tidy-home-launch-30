// Small structural index: preserves raw HTML and provider merge syntax byte-for-byte.
interface HtmlNode {tag:string;start:number;openEnd:number;end:number;closeStart:number;attrs:string;children:HtmlNode[];parent?:HtmlNode}
const VOID=new Set(['img','br','hr','meta','link','input','wbr','source']);
function index(html:string):HtmlNode {
 const root:HtmlNode={tag:'root',start:0,openEnd:0,end:html.length,closeStart:html.length,attrs:'',children:[]};const stack=[root];
 const tags=/<\/?([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;let m:RegExpExecArray|null;
 while((m=tags.exec(html))){const tag=m[1].toLowerCase(),close=m[0].startsWith('</');if(close){const n=stack.map(x=>x.tag).lastIndexOf(tag);if(n<1)continue;for(let j=stack.length-1;j>=n;j--){stack[j].closeStart=m.index;stack[j].end=tags.lastIndex;}stack.length=n;continue;}
 const parent=stack[stack.length-1];const node:HtmlNode={tag,start:m.index,openEnd:tags.lastIndex,end:tags.lastIndex,closeStart:tags.lastIndex,attrs:m[0],children:[],parent};parent.children.push(node);if(!VOID.has(tag)&&!m[0].endsWith('/>'))stack.push(node);
 }
 return root;
}
export function emailText(html:string){return html.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();}
export function extractEmailContent(html:string):{bodyHtml:string;heading?:string;ctaUrl?:string;ctaLabel?:string;lang:'en'|'es'}{
 const root=index(html),all:HtmlNode[]=[];const walk=(n:HtmlNode)=>{all.push(n);n.children.forEach(walk);};walk(root);
 const body=all.find(n=>n.tag==='body')??root;const cut:Array<[number,number]>=[];const inner=(n:HtmlNode)=>html.slice(n.openEnd,n.closeStart);const raw=(n:HtmlNode)=>html.slice(n.start,n.end);
 const contains=(n:HtmlNode,x:HtmlNode)=>x.start>=n.start&&x.end<=n.end;
 for(const n of all){
  if(['style','script','head'].includes(n.tag))cut.push([n.start,n.end]);
  if(n.tag==='div'&&/display\s*:\s*none|class="pre"/i.test(n.attrs))cut.push([n.start,n.end]);
  if(n.tag==='tr'){
   const text=emailText(inner(n));const images=/tidy-logo|tidy-logo-email|favicon|tidy-official-logo|tidy-logo-circle/.test(inner(n));
   const brandedFooter=images&&/2121 Biscayne|Tidy Home Concierge LLC/.test(text)&&text.length<420;
   const brandHeader=images&&/More life\.|Less chores\.|Home · Lawn · Car/.test(text)&&text.length<160;
   const art=/data-tidy-(?:hero-photo|hero-art|service-strip)/.test(n.attrs);
   const empty=!text&&!/\{\{|\{%/.test(inner(n))&&!/<a\b/i.test(inner(n));
   if(brandedFooter||brandHeader||art||empty)cut.push([n.start,n.end]);
  }
 }
 const heads=all.filter(n=>n.tag==='h1'&&!cut.some(([a,b])=>n.start>=a&&n.end<=b));
 const deepest=heads[heads.length-1];const heading=deepest?inner(deepest).trim():undefined;
 // Only remove duplicated shell headings; every substantive body paragraph/link is retained.
 if(heads.length>1)for(const n of heads.slice(0,-1))cut.push([n.start,n.end]);
 if(deepest)cut.push([deepest.start,deepest.end]);
 // Promote the last standalone/button link into the shared yellow CTA.
 const links=all.filter(n=>n.tag==='a'&&contains(body,n)&&!cut.some(([a,b])=>n.start>=a&&n.end<=b)&&!/mailto:|tel:|unsubscribe|privacy|terms/i.test(n.attrs));
 const btn=links.filter(n=>/padding:|display:inline-block|font-weight:(?:700|800)|class=".*(?:btn|tgold)/.test(n.attrs)).pop();
 let ctaUrl:string|undefined,ctaLabel:string|undefined;
 if(btn){ctaUrl=btn.attrs.match(/href="([\s\S]*?)"/i)?.[1];ctaLabel=emailText(inner(btn)).replace(/\s*(?:→|&rarr;|&rsaquo;)\s*$/,'');cut.push([btn.start,btn.end]);}
 const parts=cut.filter(([a,b])=>a>=body.openEnd&&b<=body.closeStart).sort((a,b)=>a[0]-b[0]);let pos=body.openEnd,content='';for(const [a,b] of parts){if(a>pos)content+=html.slice(pos,a);pos=Math.max(pos,b);}content+=html.slice(pos,body.closeStart);
 content=content.replace(/\s(?:background|bgcolor)="[^"]*"/gi,'').replace(/background(?:-color|-image)?\s*:[^;]*(?:;|(?="))/gi,'').replace(/-webkit-text-fill-color\s*:[^;]*(?:;|(?="))/gi,'').replace(/font-family\s*:[^;]*(?:;|(?="))/gi,"font-family:Montserrat,Arial,sans-serif;").replace(/(width="|width:)(?:600|640)(?:px)?/gi,'$1100%');
 content=content.replace(/color\s*:\s*#(?:fff(?:fff)?|f[1-9][a-f0-9]{4}|94a3b8|cbd5e1)\b/gi,'color:#334155');
 content=content.replace(/color\s*:\s*#[a-f0-9]{6}\b/gi,'color:#334155').replace(/font:\s*[^;]*(?:Arial|Inter)[^;]*(?:;|(?="))/gi,match=>match.replace(/Inter|Arial/g,'Montserrat'));
 // Flatten old outer framing into one readable content band; tables with actual rows stay intact.
 content=content.replace(/<table\b[^>]*>/gi,tag=>tag.replace(/width="[^"]*"/i,'width="100%"').replace(/style="([^"]*)"/i,(_m,style)=>`style="${style.replace(/(?:box-shadow|border-radius|background-position|background-size|background-repeat)\s*:[^;]*(?:;|$)/gi,'')};max-width:100%"`));
 // Provider opt-out links belong to the message, not to the replaced decorative footer.
 for(const node of all.filter(n=>n.tag==='a'&&/unsubscribe/i.test(n.attrs))){
   if(!content.includes(raw(node)))content+=`<p style="font:500 12px Montserrat,Arial,sans-serif;color:#64748B">${raw(node)}</p>`;
 }
 for(const node of all.filter(n=>n.tag==='p'&&/All services backed by/i.test(inner(n)))){
   if(!content.includes(raw(node)))content+=raw(node);
 }
 return {bodyHtml:content,heading,ctaUrl,ctaLabel,lang:/<html[^>]*lang="es"/i.test(html)?'es':'en'};
}
export function templateMergeTokens(html:string):string[]{return [...new Set(html.match(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\{[A-Za-z_][\w.]*\}/g)??[])].sort();}
