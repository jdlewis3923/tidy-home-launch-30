import "@/styles/area-utilities.css";
import { Helmet } from "react-helmet-async";
import { Link, Navigate } from "react-router-dom";
import { useHasRoleState } from "@/hooks/useHasRole";
import WorkforceCenter from "@/components/admin/WorkforceCenter";

/** /admin/workforce — Workforce & Capacity + growth finance (one place). Legacy member-count view stays at /admin/hiring-triggers. */
export default function AdminWorkforce() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  if (isLoading) return <main className="admin-page p-8">Loading…</main>;
  if (!hasRole) return <Navigate to="/login" replace />;
  return (
    <main className="admin-page mx-auto max-w-6xl px-4 py-8">
      <Helmet><title>Workforce &amp; Capacity · Tidy admin</title><meta name="robots" content="noindex" /></Helmet>
      <WorkforceCenter />
      <p className="text-xs text-muted-foreground">Older member-count view: <Link className="underline" to="/admin/hiring-triggers">Hiring triggers</Link>.</p>
    </main>
  );
}
