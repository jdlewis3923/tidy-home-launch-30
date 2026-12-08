import type { OrientationAppScreen } from "@/lib/orientation";

/**
 * Phone-frame diagrams of the Connecteam screens: Tidy's own shapes and labels, never Connecteam's
 * logo or a copied screenshot. To use a real screenshot, import the image and set it in
 * ORIENTATION_APP_SCREENSHOTS; it then fills the phone frame in place of the diagram.
 */
export type AppIcon = "calendar" | "report" | "chat" | "documents" | "updates" | "pin" | "camera";
export type AppPart =
  | { kind: "head"; en: string; es: string }
  | { kind: "tiles"; items: [AppIcon, string, string][] }
  | { kind: "list"; items: [AppIcon, string, string][] }
  | { kind: "rows"; items: [string, string][] }
  | { kind: "photos"; items: [string, string][] }
  | { kind: "map" }
  | { kind: "button"; en: string; es: string; ghost?: boolean };

export const ORIENTATION_APP_SCREENSHOTS: Partial<Record<OrientationAppScreen, string>> = {};
export const APP_SCREEN_CAPTION = {
  diagram: ["Diagram of the screen, not a screenshot.", "Diagrama de la pantalla, no una captura."],
  screenshot: ["Your Connecteam screen.", "Tu pantalla de Connecteam."],
} as const;

export const ORIENTATION_APP_SCREENS: Record<OrientationAppScreen, AppPart[]> = {
  home: [
    { kind: "head", en: "Home", es: "Inicio" },
    { kind: "tiles", items: [["calendar", "Schedule", "Horario"], ["report", "Visit Report", "Reporte de visita"], ["chat", "Chat", "Chat"], ["documents", "Documents", "Documentos"], ["updates", "Updates", "Avisos"]] },
  ],
  shift: [
    { kind: "head", en: "Shift", es: "Turno" },
    { kind: "rows", items: [["Date", "Fecha"], ["Arrival window", "Horario de llegada"], ["Address", "Dirección"], ["Service", "Servicio"], ["Home size", "Tamaño de la casa"], ["Add-ons", "Adicionales"], ["Shift notes", "Notas del turno"]] },
  ],
  clock: [
    { kind: "head", en: "Today's shift", es: "Turno de hoy" },
    { kind: "map" },
    { kind: "button", en: "Check in", es: "Check-in" },
    { kind: "button", en: "Check out", es: "Check-out", ghost: true },
  ],
  report: [
    { kind: "head", en: "Visit Report", es: "Reporte de visita" },
    { kind: "rows", items: [["10 questions", "10 preguntas"]] },
    { kind: "photos", items: [["Before", "Antes"], ["After", "Después"]] },
    { kind: "rows", items: [["Notes for next visit", "Notas para la próxima visita"], ["Issue found?", "¿Encontraste algún problema?"]] },
    { kind: "button", en: "Submit", es: "Enviar" },
  ],
  more: [
    { kind: "head", en: "Tidy", es: "Tidy" },
    { kind: "list", items: [["chat", "Chat", "Chat"], ["documents", "Documents", "Documentos"], ["updates", "Updates", "Avisos"]] },
  ],
};
