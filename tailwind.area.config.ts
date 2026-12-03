import type { Config } from "tailwindcss";
import base from "./tailwind.config";

// Utilities used only by admin and Pro screens. They build into a separate
// stylesheet (src/styles/area-utilities.css) so public pages never ship them.
export const AREA_CONTENT = [
  "./src/pages/Admin*.tsx",
  "./src/pages/admin/**/*.{ts,tsx}",
  "./src/pages/Pro*.tsx",
  "./src/pages/pro/**/*.{ts,tsx}",
  "./src/components/admin/**/*.{ts,tsx}",
  "./src/components/pro/**/*.{ts,tsx}",
];

export default { ...base, content: AREA_CONTENT } satisfies Config;
