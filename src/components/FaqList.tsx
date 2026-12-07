import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { FAQ_ITEMS, type FaqItem } from "@/lib/faq";
import { GROUP_SCOPES, useServiceScope, txt, type ScopeRow } from "@/lib/serviceScope";

/** Plain-text answer; inclusion answers are read from the published service scope. */
export function faqAnswer(item: FaqItem, es: boolean, rows: ScopeRow[]): string {
  if (!item.scope) return item.a?.[es ? 1 : 0] ?? "";
  return rows.filter(row => row.service === GROUP_SCOPES[item.scope!][0] && row.section === "included").map(row => txt(row, es ? "es" : "en")).join(" ");
}

/** Ten questions, one open at a time. */
export default function FaqList({ language, onQuestion, className = "" }: { language: string; onQuestion?: (id: string) => void; className?: string }) {
  const es = language === "es";
  const { data: rows = [] } = useServiceScope();
  return (
    <Accordion type="single" collapsible className={className} onValueChange={value => { if (value) onQuestion?.(value); }}>
      {FAQ_ITEMS.map(item => {
        const included = item.scope ? rows.filter(row => row.service === GROUP_SCOPES[item.scope!][0] && row.section === "included") : [];
        return (
          <AccordionItem key={item.id} value={item.id} className="tidy-faq-item">
            <AccordionTrigger className="min-h-[52px] gap-3 text-left text-[15px] font-semibold leading-snug">{item.q[es ? 1 : 0]}</AccordionTrigger>
            <AccordionContent className="text-sm leading-relaxed text-text-mid">
              {item.scope
                ? included.length ? <ul className="list-disc space-y-1 pl-5">{included.map(row => <li key={row.id}>{txt(row, language)}</li>)}</ul> : <p>{es ? "Cargando lo que incluye…" : "Loading what's included…"}</p>
                : <p>{item.a?.[es ? 1 : 0]}</p>}
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}
