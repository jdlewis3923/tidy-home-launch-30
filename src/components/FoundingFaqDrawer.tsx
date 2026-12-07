import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import FaqList from "./FaqList";

/** /founding questions drawer. Closing it returns to the same step; wizard state is never touched. */
export default function FoundingFaqDrawer({ open, onOpenChange, language, onQuestion }: { open: boolean; onOpenChange: (open: boolean) => void; language: string; onQuestion: (id: string) => void }) {
  const es = language === "es";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="founding-landing founding-faq-sheet max-h-[86vh] overflow-y-auto rounded-t-2xl" data-testid="founding-faq">
        <SheetHeader className="text-left">
          <SheetTitle>{es ? "Preguntas" : "Questions"}</SheetTitle>
          <SheetDescription>{es ? "Cierra para volver a tu precio. Tus selecciones se mantienen." : "Close to return to your price. Your selections stay."}</SheetDescription>
        </SheetHeader>
        <FaqList language={language} onQuestion={onQuestion} className="mt-2" />
      </SheetContent>
    </Sheet>
  );
}
