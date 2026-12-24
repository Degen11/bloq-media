// Contact form rules shared by the client-side form (ContactForm.astro) and
// the API route (pages/api/contact.ts), so the two can't drift apart.
import { CONTACT_EMAIL } from '@lib/site';

/** Upper bounds for each field; longer values are rejected, not truncated. */
export const MAX_LENGTH = { name: 100, email: 254, company: 100, message: 5000 } as const;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Where messages are delivered. The CSP's connect-src in vercel.json has to allow it. */
export const WEB3FORMS_URL = 'https://api.web3forms.com/submit';

/** Options for the form's optional "What do you need?" picker. */
export const INTERESTS = [
  'Content strategy',
  'Digital marketing',
  'Thought leadership',
  'Full campaign',
] as const;

/** What to mention in the message, shown under it once an interest is picked. */
export const INTEREST_HINTS: Record<(typeof INTERESTS)[number], string> = {
  'Content strategy':
    'Helpful to include: who you want to reach, what you publish now, and your goal.',
  'Digital marketing':
    "Helpful to include: what you're launching, your target markets, and your timeline.",
  'Thought leadership':
    "Helpful to include: the topic, who the byline is for, and where you'd like it to run.",
  'Full campaign':
    "Helpful to include: what you're launching, your timeline, and your rough budget.",
};

/** The hint for a picked interest, or '' when none (or an unknown one) is picked. */
export function interestHint(interest: string): string {
  return (INTEREST_HINTS as Record<string, string | undefined>)[interest] ?? '';
}

/** Message counter text, e.g. "1,204 / 5,000". Says so at the limit, where typing stops. */
export function messageCount(length: number): string {
  const prefix = length >= MAX_LENGTH.message ? 'Limit reached: ' : '';
  return `${prefix}${length.toLocaleString('en-US')} / ${MAX_LENGTH.message.toLocaleString('en-US')}`;
}

export type RequiredField = 'name' | 'email' | 'message';

/** Client-side check of the required fields; returns a message per bad field. */
export function validateContactForm(values: Record<RequiredField, string>) {
  const errors: Partial<Record<RequiredField, string>> = {};
  if (!values.name.trim()) errors.name = 'Enter your name.';
  const email = values.email.trim();
  if (!email) errors.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(email)) {
    errors.email = 'Enter a full email address, like jane@company.com.';
  }
  if (!values.message.trim()) errors.message = 'Enter a message.';
  return errors;
}

export interface ContactPayload {
  name: string;
  email: string;
  company: string;
  interest: string;
  message: string;
  /** Honeypot; empty for real visitors. */
  website: string;
}

/**
 * How long the form waits before it stops the spinner. Longer than the API's
 * own wait for Web3Forms, so the API's answer normally gets here first.
 */
export const SUBMIT_TIMEOUT_MS = 20_000;

/** For a send that ran out of time: it may have gone through anyway. */
export const UNCONFIRMED_MESSAGE =
  'This is taking longer than it should. Your message may still arrive, so please wait a minute before sending it again.';

export type SubmitResult =
  | { ok: true }
  /**
   * `message` says what went wrong and what to do. `unconfirmed` means it timed
   * out, so the form shouldn't claim the message wasn't sent.
   */
  | { ok: false; message: string; unconfirmed?: true };

function failureMessage(status: number): string {
  if (status === 429) return 'Too many requests. Please wait a minute and try again.';
  return 'Something went wrong on our side. Please try again.';
}

interface ApiReply {
  success?: unknown;
  message?: unknown;
  /** Set when Web3Forms won't take the message from our server: post this to it from here. */
  sendDirect?: unknown;
}

async function postJson(
  url: string,
  body: unknown,
  fetchFn: typeof fetch,
  signal: AbortSignal,
): Promise<{ status: number; data: ApiReply | null }> {
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const text = await res.text();
  let data: ApiReply | null = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Not JSON; the caller goes by the status
  }
  return { status: res.status, data };
}

/**
 * POST the form to /api/contact (and on to Web3Forms if the API asks) and boil
 * the response down to success, or failure with a message to show. The API's
 * reason wins; otherwise (network errors, timeouts, non-JSON pages from the
 * Vercel Firewall) one is picked here.
 */
export async function submitContactForm(
  payload: ContactPayload,
  fetchFn: typeof fetch = fetch,
  {
    timeoutMs = SUBMIT_TIMEOUT_MS,
    isOnline = () => globalThis.navigator?.onLine !== false,
  }: { timeoutMs?: number; isOnline?: () => boolean } = {},
): Promise<SubmitResult> {
  // Not AbortSignal.timeout(): older Safari versions don't have it
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { status, data } = await postJson('/api/contact', payload, fetchFn, controller.signal);
    if (data?.success === true) return { ok: true };
    if (data?.sendDirect) {
      const direct = await postJson(WEB3FORMS_URL, data.sendDirect, fetchFn, controller.signal);
      if (direct.data?.success === true) return { ok: true };
      // Its own messages are written for developers, so they aren't shown
      return {
        ok: false,
        message:
          direct.status === 429
            ? 'Too many requests. Please try again in an hour.'
            : failureMessage(direct.status),
      };
    }
    const reason = typeof data?.message === 'string' ? data.message : undefined;
    if (status === 504) {
      return { ok: false, unconfirmed: true, message: reason ?? UNCONFIRMED_MESSAGE };
    }
    return { ok: false, message: reason ?? failureMessage(status) };
  } catch {
    if (controller.signal.aborted) {
      return { ok: false, unconfirmed: true, message: UNCONFIRMED_MESSAGE };
    }
    return {
      ok: false,
      message: isOnline()
        ? "We couldn't reach our server. Check your connection and try again."
        : "You're offline. Reconnect and try again; your message is still here.",
    };
  } finally {
    clearTimeout(timer);
  }
}

// Some mail apps and browsers drop mailto: links longer than about 2,000 characters
const MAX_MAILTO_LENGTH = 2000;

/**
 * The "Email us instead" link after a failed send, filled in with what the
 * visitor typed. A message too long for a link is left out, not cut short.
 */
export function emailFallbackHref({
  name,
  company,
  interest,
  message,
}: Pick<ContactPayload, 'name' | 'company' | 'interest' | 'message'>): string {
  const base = `mailto:${CONTACT_EMAIL}`;
  try {
    const topic = interest ? `${interest} inquiry` : 'Website inquiry';
    const subject = encodeURIComponent(name ? `${topic} from ${name}` : topic);
    const short = `${base}?subject=${subject}`;
    if (!message) return short;
    const signature = [name, company].filter(Boolean).join('\n');
    const body = `${message}\n\n${signature}`.replace(/\r?\n/g, '\r\n');
    const full = `${short}&body=${encodeURIComponent(body)}`;
    return full.length <= MAX_MAILTO_LENGTH ? full : short;
  } catch {
    // encodeURIComponent throws on half an emoji
    return base;
  }
}

/**
 * Copy text with the Clipboard API. Returns false when the API is missing or
 * the write is refused, so the caller can fall back (the form selects the address).
 */
export async function copyText(
  text: string,
  clipboard: Pick<Clipboard, 'writeText'> | undefined = globalThis.navigator?.clipboard,
): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
