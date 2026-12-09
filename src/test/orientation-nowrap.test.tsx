import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { ORIENTATION_SECTIONS } from "@/lib/orientation";
import { orientationCopyWithScope } from "@/lib/orientation-scope";
import { OrientationSlide, orientationSlides } from "@/components/pro/orientation/OrientationSlide";
import { OrientationContent } from "@/components/pro/orientation/OrientationContent";
import scopeRows from "./fixtures/service-scope-2026-12-08.json";

const PHONE = /\(\d{3}\)\s?\d{3}[-.\s]\d{4}/g;
const loose = (html: string) => (html.replace(/<span class="orientation-nowrap">[^<]*<\/span>/g, "").match(PHONE) ?? []);

describe("a phone number never breaks across lines", () => {
  const slides = orientationSlides(ORIENTATION_SECTIONS, orientationCopyWithScope(scopeRows as never, [] as never));
  it("every number on every slide sits inside a no-wrap span (screen and PDF)", () => {
    let wrapped = 0;
    slides.forEach((slide, i) => {
      for (const exporting of [true, false]) {
        const html = renderToStaticMarkup(createElement(OrientationSlide, { slide, page: i + 1, total: slides.length, exporting }));
        expect([slide.block.title, loose(html)]).toEqual([slide.block.title, []]);
        wrapped += (html.match(/orientation-nowrap/g) ?? []).length;
      }
    });
    expect(wrapped).toBeGreaterThanOrEqual(12);
  });
  it("the reading view wraps them too", () => {
    for (const { block } of slides) expect(loose(renderToStaticMarkup(createElement(OrientationContent, { block })))).toEqual([]);
  });
});
