import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';
import { EMAIL_RE, INTERESTS, MAX_LENGTH, UNCONFIRMED_MESSAGE, WEB3FORMS_URL } from '@lib/contact';
import { SITE_NAME, TEAM_EMAIL } from '@lib/site';
import { clientIp, createRateLimiter } from '@lib/rateLimit';

// Per-IP courtesy limit: one valid submission a minute per warm instance.
// See src/lib/rateLimit.ts for why the real guard is the Vercel Firewall rule.
const WINDOW_MS = 60_000;
const limiter = createRateLimiter({ windowMs: WINDOW_MS, maxEntries: 500 });

// Hashes of messages that went through. If our answer got lost on the way back,
// the visitor sends the same message again, and should hear that it was sent.
const delivered = createRateLimiter({ windowMs: WINDOW_MS, maxEntries: 500 });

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
    // Logged because a browser extension filling it in for a real visitor looks the same
    console.warn('[contact] Dropped a submission: the honeypot field was filled in');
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

  const w3Key = import.meta.env.PUBLIC_WEB3FORMS_KEY;
  const submission = {
    access_key: w3Key,
    subject: `New inquiry — ${SITE_NAME} website`,
    from_name: `${SITE_NAME} Website`,
    cc: TEAM_EMAIL,
    name,
    email,
    company,
    interest: interest || 'Not specified',
    message,
  };
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([ip, submission]))
    .digest('hex');

  if (delivered.has(fingerprint)) return json({ success: true });

  // Checked after validation so only well-formed submissions use up the slot
  if (!limiter.check(ip)) {
    const res = fail('Too many requests. Please wait a minute and try again.', 429);
    res.headers.set('Retry-After', String(WINDOW_MS / 1000));
    return res;
  }

  let timedOut = false;
  try {
    const res = await fetch(WEB3FORMS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(submission),
      signal: AbortSignal.timeout(WEB3FORMS_TIMEOUT_MS),
    });
    // null when it isn't JSON: a page from the firewall in front of Web3Forms
    const data = await res.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
    if (data?.success) {
      delivered.check(fingerprint);
      return json({ success: true });
    }
    // Only the reason: the visitor's details don't belong in the logs
    console.error(
      '[contact] Web3Forms refused the message:',
      res.status,
      data ? data.message : 'not JSON, probably its firewall',
    );
    // Web3Forms only takes requests from servers on a paid plan with an
    // allowlisted IP. The rest get a 403, a firewall page, or a rate limit
    // shared with everyone else on Vercel. That's about where the request came
    // from, not the message, so the form can send it instead: the access keys
    // are public by design.
    if (w3Key && (!data || res.status === 403 || res.status === 429)) {
      limiter.release(ip);
      return json({ success: false, sendDirect: submission }, 502);
    }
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
