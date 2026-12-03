/** Required integration gate: a missing credential is a failure, never a skipped/green test. */
const url = process.env.TIDY_TEST_BACKEND_URL;
const key = process.env.TIDY_TEST_PUBLISHABLE_KEY;
const token = process.env.TIDY_TEST_ADMIN_TOKEN;
if (!url || !key || !token) throw new Error('Database trigger CI requires backend URL, public key, and a short-lived admin test token. No tests were skipped.');
const response = await fetch(`${url}/rest/v1/rpc/payment_trigger_regression`, {
 method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}',
});
if (!response.ok) throw new Error(`Database trigger regression failed (${response.status}); check test credentials and database migrations.`);
const result = await response.json();
if (result.passed !== true || result.rows_retained !== 0 || result.live_shaped_events !== 3 || result.replayed_events !== 6 || !Array.isArray(result.subscription_triggers) || result.subscription_triggers.length < 10) throw new Error('Database trigger regression did not prove insert/update, repeated paid events, and rollback.');
const refundResponse = await fetch(`${url}/rest/v1/rpc/owner_refund_cleanup_regression`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' });
if (!refundResponse.ok) throw new Error(`Owner refund regression failed (${refundResponse.status})`);
const refund = await refundResponse.json();
if (refund.passed !== true || refund.rolled_back !== true || refund.duplicate_safe !== true || refund.wrong_invoice_blocked !== true) throw new Error('Owner refund regression incomplete');
console.log(`PASS: ${result.subscription_triggers.length} enabled subscription triggers; invoice.paid + subscription.created/updated twice; zero retained fixtures.`);
export {};
