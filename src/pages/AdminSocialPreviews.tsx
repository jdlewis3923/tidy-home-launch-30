import "@/styles/area-utilities.css";
/**
 * /admin/social-previews — the v4 Instagram/Facebook, LinkedIn, Nextdoor and Google Business Profile drafts shown as they would appear in each feed,
 * read straight from the calendar rows. Read-only: nothing here schedules, approves or posts.
 */
import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, ChevronLeft, ChevronRight, Heart, MessageCircle, Repeat2, Send, Share2, ThumbsUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import logo from "@/assets/tidy-official-logo.webp";

type Slide = { url: string; alt: string };
type Poll = { question: string; options: string[]; days: number };
type Draft = { id: string; channel: string; scheduled_for: string | null; title: string | null; caption: string | null; status: string; format: string | null; pillar: string | null; slides: Slide[] | null; poll: Poll | null; document_url: string | null; source_key: string | null; notes: string | null };
const LINKEDIN_NOTE: Record<string, string> = { document: "Publishes automatically once LinkedIn is connected; held until then.", poll: "Publishes as a poll once LinkedIn is connected; otherwise as a text post with the options." };
const when = (iso: string | null) => iso ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) + " ET" : "No time set";
const summary = (d: Draft) => (d.title ?? "").replace(/^\[v4\]\s*/, "");

function Slides({ slides, ratio }: { slides: Slide[]; ratio: string }) {
  const [i, setI] = useState(0);
  const s = slides[i];
  return <div className="relative bg-slate-100" style={{ aspectRatio: ratio }} data-testid="social-preview-slides">
    <img src={s.url} alt={s.alt} loading="lazy" className="h-full w-full object-cover" />
    {slides.length > 1 && <>
      <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">{i + 1}/{slides.length}</span>
      {i > 0 && <button type="button" aria-label="Previous slide" onClick={() => setI(i - 1)} className="absolute left-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow"><ChevronLeft size={18} /></button>}
      {i < slides.length - 1 && <button type="button" aria-label="Next slide" onClick={() => setI(i + 1)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow"><ChevronRight size={18} /></button>}
    </>}
  </div>;
}

function Meta({ d }: { d: Draft }) {
  return <div className="mb-2 text-xs text-muted-foreground" data-testid="social-preview-meta">
    <p className="m-0 font-semibold uppercase tracking-wide text-foreground">{when(d.scheduled_for)}</p>
    <p className="m-0">{summary(d)}</p>
    <p className="m-0">{[d.format, d.pillar, d.slides?.length ? `${d.slides.length} image${d.slides.length === 1 ? "" : "s"}` : null, `status: ${d.status}`].filter(Boolean).join(" · ")}</p>
    {d.channel === "linkedin" && LINKEDIN_NOTE[d.format ?? ""] && <p className="m-0 font-semibold text-amber-700">{LINKEDIN_NOTE[d.format ?? ""]}</p>}
  </div>;
}

function Instagram({ d }: { d: Draft }) {
  const slides = d.slides ?? [];
  return <figure className="m-0 w-full max-w-[390px]" data-testid="social-preview-instagram"><Meta d={d} />
    <div className="overflow-hidden rounded-xl border border-border bg-white text-slate-900">
      <div className="flex items-center gap-2 px-3 py-2"><img src={logo} alt="" className="h-8 w-8 rounded-full" /><span className="text-sm font-semibold">jointidy</span></div>
      {slides.length > 0 && <Slides slides={slides} ratio="4 / 5" />}
      <div className="flex items-center gap-4 px-3 pt-2"><Heart size={22} /><MessageCircle size={22} /><Send size={22} /><Bookmark size={22} className="ml-auto" /></div>
      <p className="m-0 whitespace-pre-wrap break-words px-3 pb-3 pt-2 text-sm leading-snug"><span className="font-semibold">jointidy</span> {d.caption}</p>
    </div>
  </figure>;
}

function LinkedIn({ d }: { d: Draft }) {
  const slides = d.slides ?? [];
  return <figure className="m-0 w-full max-w-[520px]" data-testid="social-preview-linkedin"><Meta d={d} />
    <div className="overflow-hidden rounded-xl border border-border bg-white text-slate-900">
      <div className="flex items-center gap-2 px-4 py-3"><img src={logo} alt="" className="h-11 w-11 rounded" /><div><p className="m-0 text-sm font-semibold">Tidy Home Concierge</p><p className="m-0 text-xs text-slate-500">Company · Miami, Florida</p></div></div>
      <p className="m-0 whitespace-pre-wrap break-words px-4 pb-3 text-sm leading-relaxed">{d.caption}</p>
      {d.poll && <div className="mx-4 mb-3 rounded-lg border border-slate-300 p-3" data-testid="social-preview-poll">
        <p className="m-0 text-sm font-semibold">{d.poll.question}</p>
        {d.poll.options.map(o => <p key={o} className="m-0 mt-2 rounded-full border border-blue-600 px-3 py-1.5 text-center text-sm font-semibold text-blue-700">{o}</p>)}
        <p className="m-0 mt-2 text-xs text-slate-500">Poll open for {d.poll.days} days</p>
      </div>}
      {slides.length > 0 && <Slides slides={slides} ratio="4 / 5" />}
      {d.document_url && <p className="m-0 px-4 pt-2 text-xs"><a className="text-blue-700 underline" href={d.document_url} target="_blank" rel="noreferrer">Open the PDF that is uploaded to LinkedIn</a></p>}
      <div className="mt-2 flex items-center justify-around border-t border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1"><ThumbsUp size={16} />Like</span><span className="flex items-center gap-1"><MessageCircle size={16} />Comment</span><span className="flex items-center gap-1"><Repeat2 size={16} />Repost</span><span className="flex items-center gap-1"><Send size={16} />Send</span></div>
    </div>
  </figure>;
}

const HAND_NOTE = "Approved and scheduled. It goes out through the same daily queue as the other Nextdoor and Google posts and replaces the old post on its date.";
const BUTTONS: Record<string, string> = { LEARN_MORE: "Learn more", CALL: "Call now" };
/** The Google post's button, read from the "cta:" line saved with the draft. */
const cta = (d: Draft) => { const m = /^cta: (\S+)(?: (\S+))?$/m.exec(d.notes ?? ""); return m ? { label: BUTTONS[m[1]] ?? m[1], url: m[2] ?? null } : null; };

function Nextdoor({ d }: { d: Draft }) {
  const s = d.slides?.[0];
  return <figure className="m-0 w-full max-w-[440px]" data-testid="social-preview-nextdoor"><Meta d={d} /><p className="-mt-1 mb-2 text-xs font-semibold text-emerald-700">{d.status === "draft" ? "Draft, not scheduled." : HAND_NOTE}</p>
    <div className="overflow-hidden rounded-xl border border-border bg-white text-slate-900">
      <div className="flex items-center gap-2 px-4 py-3"><img src={logo} alt="" className="h-10 w-10 rounded-full" /><div><p className="m-0 text-sm font-semibold">Tidy Home Concierge</p><p className="m-0 text-xs text-slate-500">Local business · Pinecrest and Kendall</p></div></div>
      <p className="m-0 whitespace-pre-wrap break-words px-4 pb-3 text-sm leading-relaxed">{d.caption}</p>
      {s && <img src={s.url} alt={s.alt} loading="lazy" className="block w-full" />}
      <div className="flex items-center gap-6 border-t border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1"><Heart size={16} />Like</span><span className="flex items-center gap-1"><MessageCircle size={16} />Comment</span><span className="flex items-center gap-1"><Share2 size={16} />Share</span></div>
    </div>
  </figure>;
}

function Google({ d }: { d: Draft }) {
  const s = d.slides?.[0]; const b = cta(d);
  return <figure className="m-0 w-full max-w-[400px]" data-testid="social-preview-google"><Meta d={d} /><p className="-mt-1 mb-2 text-xs font-semibold text-emerald-700">{d.status === "draft" ? "Draft, not scheduled." : HAND_NOTE}</p>
    <div className="overflow-hidden rounded-xl border border-border bg-white text-slate-900">
      {s && <img src={s.url} alt={s.alt} loading="lazy" className="block w-full object-cover" style={{ aspectRatio: "4 / 3" }} />}
      <div className="flex items-center gap-2 px-4 pt-3"><img src={logo} alt="" className="h-7 w-7 rounded-full" /><p className="m-0 text-sm font-semibold">Tidy Home Concierge</p></div>
      <p className="m-0 whitespace-pre-wrap break-words px-4 pt-2 text-sm leading-relaxed">{d.caption}</p>
      <p className="m-0 px-4 pb-3 pt-2 text-sm font-semibold text-blue-700" data-testid="social-preview-google-button">{b ? b.label : "No button set"}{b?.url && <span className="block break-all text-xs font-normal text-slate-500">{b.url}</span>}</p>
    </div>
  </figure>;
}

export default function AdminSocialPreviews() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const q = useQuery({
    queryKey: ["social-previews"], enabled: !!hasRole, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("social_launch_posts")
        .select("id, channel, scheduled_for, title, caption, status, format, pillar, slides, poll, document_url, source_key, notes")
        .eq("theme", "v4").is("archived_at", null).order("scheduled_for");
      if (error) throw error;
      return (data ?? []) as unknown as Draft[];
    },
  });
  if (isLoading) return null;
  if (!hasRole) return <Navigate to="/" replace />;
  const ig = (q.data ?? []).filter(d => d.channel === "meta_combined");
  const li = (q.data ?? []).filter(d => d.channel === "linkedin");
  const nd = (q.data ?? []).filter(d => d.channel === "nextdoor");
  const gb = (q.data ?? []).filter(d => d.channel === "google_business");
  return <main className="mx-auto max-w-[1120px] px-4 py-8">
    <Link to="/admin/social" className="text-sm text-primary underline">Social calendar</Link>
    <h1 className="mt-2 text-2xl font-bold text-foreground">Social post previews</h1>
    <p className="mt-1 text-sm text-muted-foreground">Posts shown as they would appear in each feed. This page only shows them. Approved Instagram/Facebook and LinkedIn posts publish by themselves at the time shown; approved Nextdoor and Google posts go out through the same daily queue as the other Nextdoor and Google posts and replace the old posts on those dates.</p>
    {q.isLoading && <p className="mt-6 text-sm text-muted-foreground">Loading the drafts…</p>}
    {q.isError && <p className="mt-6 text-sm text-destructive">The drafts could not load.</p>}
    {q.data && <p className="mt-3 inline-block rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground" data-testid="social-preview-count">{ig.length} Instagram/Facebook · {li.length} LinkedIn · {nd.length} Nextdoor · {gb.length} Google · {(q.data ?? []).filter(d => d.status !== "draft").length} not a draft</p>}

    {ig.length > 0 && <section className="mt-10" data-testid="social-preview-grid">
      <h2 className="text-lg font-bold text-foreground">Instagram grid</h2>
      <p className="mt-1 text-sm text-muted-foreground">Newest first, as the profile shows them.</p>
      <div className="mt-4 grid max-w-[390px] grid-cols-3 gap-0.5">{[...ig].reverse().map(d => d.slides?.[0] && <img key={d.id} src={d.slides[0].url} alt={d.slides[0].alt} loading="lazy" className="w-full object-cover" style={{ aspectRatio: "4 / 5" }} />)}</div>
    </section>}

    {ig.length > 0 && <section className="mt-12"><h2 className="text-lg font-bold text-foreground">Instagram and Facebook feed</h2>
      <div className="mt-4 grid justify-items-center gap-10 md:grid-cols-2">{ig.map(d => <Instagram key={d.id} d={d} />)}</div></section>}
    {li.length > 0 && <section className="mt-12"><h2 className="text-lg font-bold text-foreground">LinkedIn feed</h2>
      <div className="mt-4 grid justify-items-center gap-10 md:grid-cols-2">{li.map(d => <LinkedIn key={d.id} d={d} />)}</div></section>}
    {nd.length > 0 && <section className="mt-12" data-testid="social-preview-nextdoor-section"><h2 className="text-lg font-bold text-foreground">Nextdoor</h2>
      <p className="mt-1 text-sm text-muted-foreground">One post every 2 days, written to Pinecrest, Kendall and Kendall West neighbors.</p>
      <div className="mt-4 grid justify-items-center gap-10 md:grid-cols-2">{nd.map(d => <Nextdoor key={d.id} d={d} />)}</div></section>}
    {gb.length > 0 && <section className="mt-12" data-testid="social-preview-google-section"><h2 className="text-lg font-bold text-foreground">Google Business Profile</h2>
      <p className="mt-1 text-sm text-muted-foreground">Two short updates a week, each with one button.</p>
      <div className="mt-4 grid justify-items-center gap-10 md:grid-cols-2">{gb.map(d => <Google key={d.id} d={d} />)}</div></section>}
  </main>;
}
