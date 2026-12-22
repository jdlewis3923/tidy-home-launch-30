import "@/styles/area-utilities.css";
import type { OrientationBlock } from "@/lib/orientation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Columns2, Check, RotateCcw, X } from "lucide-react";
import { orientationImage } from "@/lib/orientation-design";
import { ORIENTATION_STANDARDS } from "@/lib/orientation-standards";
import { nb } from "./noBreak";

export function OrientationImages({ block, eager = false, interactive = false }: { block: OrientationBlock; eager?: boolean; interactive?: boolean }) {
  const [mode, setMode] = useState<"both" | "right" | "wrong">("both");
  const image = (name: string, alt: string) => !orientationImage(name) ? null : <img src={orientationImage(name)} loading={eager ? "eager" : "lazy"} width={1344} height={768} alt={alt} className="orientation-photo" />;
  if (block.pair) {
    const standard = ORIENTATION_STANDARDS[block.pair];
    return <div className="orientation-comparison">{interactive && <div className="orientation-comparison-controls" role="group" aria-label="Compare results / Comparar resultados">{([['both', Columns2, 'Both / Ambos'], ['right', Check, 'Right / Correcto'], ['wrong', RotateCcw, 'Rework / Corregir']] as const).map(([value, Icon, label]) => <Button key={value} size="sm" variant="outline" aria-pressed={mode === value} onClick={() => setMode(value)}><Icon />{nb(label)}</Button>)}</div>}<div key={mode} className={`orientation-pair ${mode !== "both" ? "single-result" : ""}`}>
      <figure hidden={mode === "wrong"}>{image(`${block.pair}-R`, "Accepted result")}<figcaption className="orientation-accept"><Check aria-hidden="true" /> RIGHT / CORRECTO</figcaption><ul className="orientation-result-direction"><li>{nb(standard.right)}<p lang="es">{nb(standard.rightEs)}</p></li></ul></figure>
      <figure hidden={mode === "right"}>{image(`${block.pair}-W`, "Result to rework")}<figcaption className="orientation-rework"><X aria-hidden="true" /> REWORK / CORREGIR</figcaption><ul className="orientation-result-direction"><li>{nb(standard.wrong)}<p lang="es">{nb(standard.wrongEs)}</p></li></ul></figure>
    </div></div>;
  }
  return block.image && orientationImage(block.image) ? image(block.image, block.title) : null;
}
export function OrientationContent({ block }: { block: OrientationBlock }) {
  return <section className={`orientation-reading-block ${block.pair ? "has-pair" : ""}`}>
    <div className="orientation-reading-copy"><h2>{nb(block.title)}</h2><p className="orientation-body">{nb(block.body)}</p><div className="orientation-spanish" lang="es"><h3>{nb(block.esTitle)}</h3><p>{nb(block.es)}</p></div></div>
    <OrientationImages block={block} interactive />
    {block.title === "Your kit" && <p className="orientation-kit-note">Car door magnets required on the job.<br /><span lang="es">Imanes para las puertas del carro: obligatorios durante el trabajo.</span></p>}
  </section>;
}
export function OrientationFooter() { return <footer className="orientation-footer">Result pictures are illustrations of the standard.<br /><span lang="es">Las imágenes de resultados ilustran el estándar.</span></footer>; }