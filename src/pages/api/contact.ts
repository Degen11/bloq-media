import type { APIRoute } from 'astro';
import { EMAIL_RE, INTERESTS, MAX_LENGTH, UNCONFIRMED_MESSAGE } from '@lib/contact';
import { SITE_NAME, TEAM_EMAIL } from '@lib/site';
import { clientIp, createRateLimiter } from '@lib/rateLimit';

// Per-IP courtesy limit: one valid submission a minute per warm instance.
// See src/lib/rateLimit.ts for why the real guard is the Vercel Firewall rule.
const WINDOW_MS = 60_000;
const limiter = createRateLimiter({ windowMs: WINDOW_MS, maxEntries: 500 });

// Has to stay under the form's SUBMIT_TIMEOUT_MS so the visitor gets our answer
const WEB3FORMS_TIMEOUT_MS = 10_000;

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fail = (message: string, status: number) => json({ success: false, message }, status);

// Trimmed string, '' when absent, or null when the value isn't a string.
// Single-line fields also have line breaks collapsed to spaces.
function field(value: unknown, singleLine = true): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  return (singleLine ? value.replace(/[\r\n]+/g, ' ') : value).trim();
}

export const POST: APIRoute = async ({ request }) => {
  const ip = clientIp(request.headers);

  let body: Record<string, unknown> | null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail('Invalid request.', 400);
  }

  // Honeypot — bots fill this in, humans don't
  if (body.website) {
    return json({ success: true });
  }

  const name = field(body.name);
  const email = field(body.email);
  const company = field(body.company);
  const message = field(body.message, false);
  const interest = field(body.interest);
  if (
    name === null ||
    email === null ||
    company === null ||
    message === null ||
    interest === null
  ) {
    return fail('Invalid request.', 400);
  }
  if (!name || !email || !message) {
    return fail('Missing required fields.', 400);
  }
  if (
    name.length > MAX_LENGTH.name ||
    email.length > MAX_LENGTH.email ||
    company.length > MAX_LENGTH.company ||
    message.length > MAX_LENGTH.message ||
    !EMAIL_RE.test(email) ||
    // Optional picker: empty, or one of the listed options
    (interest !== '' && !(INTERESTS as readonly string[]).includes(interest))
  ) {
    return fail('Invalid request.', 400);
  }

  // Checked after validation so only well-formed submissions use up the slot
  if (!limiter.check(ip)) {
    const res = fail('Too many requests. Please wait a minute and try again.', 429);
    res.headers.set('Retry-After', String(WINDOW_MS / 1000));
    return res;
  }

  const w3Key = import.meta.env.PUBLIC_WEB3FORMS_KEY;
  let timedOut = false;
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: w3Key,
        subject: `New inquiry — ${SITE_NAME} website`,
        from_name: `${SITE_NAME} Website`,
        cc: TEAM_EMAIL,
        name,
        email,
        company,
        interest: interest || 'Not specified',
        message,
      }),
      signal: AbortSignal.timeout(WEB3FORMS_TIMEOUT_MS),
    });
    const data = await res.json();
    if (data.success) {
      return json({ success: true });
    }
    // Only the reason: the visitor's details don't belong in the logs
    console.error('[contact] Web3Forms refused the message:', res.status, data.message);
  } catch (error) {
    timedOut = error instanceof DOMException && error.name === 'TimeoutError';
    console.error('[contact] Web3Forms request failed:', String(error));
  }

  // As far as we know nothing was sent, so don't hold a retry back
  limiter.release(ip);

  if (timedOut) return fail(UNCONFIRMED_MESSAGE, 504);

  // The form's error notice adds its own "Email us instead" link after this text
  return fail('Something went wrong on our side. Please try again later.', 500);
};
