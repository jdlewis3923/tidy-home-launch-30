export function cronOutcome(status: number, body: Record<string, unknown>): 'completed' | 'partial' | 'failed' | 'refused' | 'skipped' {
  if (status === 401 || status === 403) return 'refused';
  if (status >= 400 || body.ok === false || body.error) return 'failed';
  if (body.skipped && !body.inserted) return 'skipped';
  if ((Array.isArray(body.problems) && body.problems.length) || (Array.isArray(body.errors) && body.errors.length)
    || (Array.isArray(body.results) && body.results.some((r) => r && typeof r === 'object' && (r as { status?: string }).status === 'unknown'))) return 'partial';
  return 'completed';
}