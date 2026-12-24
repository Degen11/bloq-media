/**
 * Client-side contact form logic: validation, how API responses are turned
 * into success or an error message, and the copy-email helper.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  copyText,
  emailFallbackHref,
  interestHint,
  INTERESTS,
  MAX_LENGTH,
  messageCount,
  submitContactForm,
  validateContactForm,
  WEB3FORMS_URL,
  type ContactPayload,
} from '@lib/contact';

describe('validateContactForm', () => {
  const valid = { name: 'Jane', email: 'jane@example.com', message: 'Hello' };

  it('accepts a complete form', () => {
    expect(validateContactForm(valid)).toEqual({});
  });

  it('flags every missing required field at once', () => {
    expect(validateContactForm({ name: ' ', email: '', message: '\n' })).toEqual({
      name: 'Enter your name.',
      email: 'Enter your email address.',
      message: 'Enter a message.',
    });
  });

  it.each(['jane', 'jane@', 'jane@example', 'ja ne@example.com'])('rejects email %j', (email) => {
    expect(validateContactForm({ ...valid, email })).toEqual({
      email: 'Enter a full email address, like jane@company.com.',
    });
  });
});

describe('message help', () => {
  it('has a hint for every interest, and none when nothing is picked', () => {
    for (const interest of INTERESTS) expect(interestHint(interest)).not.toBe('');
    expect(interestHint('')).toBe('');
    expect(interestHint('Something else')).toBe('');
  });

  it('counts against the same limit the API enforces', () => {
    expect(messageCount(0)).toBe('0 / 5,000');
    expect(messageCount(1204)).toBe('1,204 / 5,000');
  });

  it('says so when the limit is reached, since extra text is cut off', () => {
    expect(messageCount(MAX_LENGTH.message - 1)).toBe('4,999 / 5,000');
    expect(messageCount(MAX_LENGTH.message)).toBe('Limit reached: 5,000 / 5,000');
  });
});

describe('submitContactForm', () => {
  const payload: ContactPayload = {
    name: 'Jane',
    email: 'jane@example.com',
    company: '',
    interest: 'Full campaign',
    message: 'Hello',
    website: '',
  };
  const respond = (body: BodyInit, status = 200) =>
    vi.fn<typeof fetch>(async () => new Response(body, { status }));

  it('posts the payload as JSON to /api/contact', async () => {
    const fetchFn = respond(JSON.stringify({ success: true }));
    await submitContactForm(payload, fetchFn);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('/api/contact');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(payload);
  });

  it('reports success', async () => {
    const result = await submitContactForm(payload, respond(JSON.stringify({ success: true })));
    expect(result).toEqual({ ok: true });
  });

  it("passes the server's reason through (e.g. the rate-limit notice)", async () => {
    const body = JSON.stringify({ success: false, message: 'Too many requests.' });
    const result = await submitContactForm(payload, respond(body, 429));
    expect(result).toEqual({ ok: false, message: 'Too many requests.' });
  });

  it('explains a non-JSON 429, like the firewall page', async () => {
    const result = await submitContactForm(payload, respond('Too Many Requests', 429));
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/wait a minute/i) });
  });

  it('explains any other non-JSON failure', async () => {
    const result = await submitContactForm(payload, respond('<h1>500</h1>', 500));
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/on our side/i) });
  });

  const failToFetch = () =>
    vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });

  it('blames the connection when the request never gets through', async () => {
    const result = await submitContactForm(payload, failToFetch(), { isOnline: () => true });
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/connection/i) });
  });

  it('says the visitor is offline when they are', async () => {
    const result = await submitContactForm(payload, failToFetch(), { isOnline: () => false });
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/offline/i) });
  });

  it('gives up on a request that never answers, without claiming it failed', async () => {
    const hang = vi.fn<typeof fetch>(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
        }),
    );
    const result = await submitContactForm(payload, hang, { timeoutMs: 5 });
    expect(result).toEqual({
      ok: false,
      unconfirmed: true,
      message: expect.stringMatching(/may still arrive/i),
    });
  });

  it.each([
    ['our API', JSON.stringify({ success: false, message: 'Upstream is slow.' })],
    ['the host', 'FUNCTION_INVOCATION_TIMEOUT'],
  ])('treats a 504 from %s as unconfirmed, since the message may be through', async (_, body) => {
    const result = await submitContactForm(payload, respond(body, 504));
    expect(result).toMatchObject({ ok: false, unconfirmed: true });
  });

  describe('when the API asks for the message to be sent from the browser', () => {
    const sendDirect = { access_key: 'key', message: 'Hello' };
    const relay = (direct: () => Response) =>
      vi.fn<typeof fetch>(async (url) =>
        url === WEB3FORMS_URL
          ? direct()
          : new Response(JSON.stringify({ success: false, sendDirect }), { status: 502 }),
      );

    it('posts it to Web3Forms and reports success', async () => {
      const fetchFn = relay(() => new Response(JSON.stringify({ success: true })));
      expect(await submitContactForm(payload, fetchFn)).toEqual({ ok: true });
      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(fetchFn.mock.calls[1][0]).toBe(WEB3FORMS_URL);
      expect(JSON.parse(fetchFn.mock.calls[1][1]?.body as string)).toEqual(sendDirect);
    });

    it.each([
      [400, /on our side/i],
      [429, /in an hour/i],
    ])('explains a %i itself instead of showing the developer message', async (status, text) => {
      const body = JSON.stringify({ success: false, message: 'Invalid access_key' });
      const result = await submitContactForm(
        payload,
        relay(() => new Response(body, { status })),
      );
      expect(result).toEqual({ ok: false, message: expect.stringMatching(text) });
    });
  });

  it('does not treat a truthy non-boolean success as success', async () => {
    const result = await submitContactForm(payload, respond(JSON.stringify({ success: 'yes' })));
    expect(result.ok).toBe(false);
  });
});

describe('emailFallbackHref', () => {
  const parse = (href: string) => new URL(href).searchParams;

  it('carries what the visitor typed into the email', () => {
    const href = emailFallbackHref({
      name: 'Jane & Co',
      company: 'Acme',
      interest: 'Full campaign',
      message: 'Line 1\nLine 2?',
    });
    expect(href).toMatch(/^mailto:hello@bloq\.media\?/);
    // mailto: needs %20 for spaces; "+" would show up literally in the email
    expect(href).not.toContain('+');
    expect(parse(href).get('subject')).toBe('Full campaign inquiry from Jane & Co');
    expect(parse(href).get('body')).toBe('Line 1\r\nLine 2?\r\n\r\nJane & Co\r\nAcme');
  });

  it('works with nothing filled in', () => {
    const href = emailFallbackHref({ name: '', company: '', interest: '', message: '' });
    expect(parse(href).get('subject')).toBe('Website inquiry');
    expect(parse(href).has('body')).toBe(false);
  });

  it('leaves out a message too long for a mailto link instead of cutting it short', () => {
    const href = emailFallbackHref({
      name: 'Jane',
      company: '',
      interest: '',
      message: 'é'.repeat(1000),
    });
    expect(parse(href).has('body')).toBe(false);
    expect(href.length).toBeLessThan(2000);
  });

  it('survives half an emoji, which encodeURIComponent throws on', () => {
    const values = { name: 'Jane', company: '', interest: '', message: 'Hi \ud83d' };
    expect(() => emailFallbackHref(values)).not.toThrow();
  });
});

describe('copyText', () => {
  it('writes the text and reports success', async () => {
    const writeText = vi.fn(async () => {});
    expect(await copyText('hello@bloq.media', { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello@bloq.media');
  });

  it('reports failure when the browser refuses the write', async () => {
    const writeText = vi.fn(async () => {
      throw new DOMException('denied', 'NotAllowedError');
    });
    expect(await copyText('hello@bloq.media', { writeText })).toBe(false);
  });

  it('reports failure when there is no Clipboard API', async () => {
    vi.stubGlobal('navigator', {});
    try {
      expect(await copyText('hello@bloq.media')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
