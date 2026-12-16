import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';
process.env.FRONTEND_URL ||= 'http://localhost:5173';
process.env.FIELD_OFFICER_URL ||= 'http://localhost:5175';
process.env.GROQ_API_KEY = 'test-groq-api-key-not-real';
process.env.GROQ_MODEL = 'qwen/qwen3-32b';

import { createApp } from '../src/app';
import {
  enforceChatbotRateLimit,
  resetChatbotRateLimiter,
} from '../src/features/chatbot/chatbot.service';
import { MAX_CHAT_MESSAGE_LENGTH } from '../src/features/chatbot/chatbot.validator';
import { User, UserRole } from '../src/models/user.model';

const app = createApp();
let server: http.Server;
let baseUrl: string;
const originalFetch = globalThis.fetch;

function makeToken(userId: Types.ObjectId, role: UserRole): string {
  return jwt.sign({ role }, process.env.JWT_SECRET!, {
    subject: userId.toString(),
    expiresIn: '1d',
  });
}

function mockAuthUser(userId: Types.ObjectId, role: UserRole) {
  mock.method(User, 'findById', () => ({
    select: () =>
      Promise.resolve({
        _id: userId,
        id: userId.toString(),
        role,
        isActive: true,
        emailVerified: true,
      }),
  }));
}

async function postChatbot(
  body: unknown,
  token?: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await originalFetch(`${baseUrl}/api/chatbot/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body: json };
}

describe('HRIDAYA Chatbot API (/api/chatbot/message)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetChatbotRateLimiter();
    mock.restoreAll();
  });

  test('1 & 2. Rejects unauthenticated request (401) and allows authenticated request', async () => {
    const unauth = await postChatbot({ message: 'Hello', history: [] });
    assert.equal(unauth.status, 401);

    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Welcome! You can browse verified needs on your dashboard.',
                  action: 'NAVIGATE',
                  route: '/donor',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const authRes = await postChatbot(
      { message: 'How can I donate?', history: [] },
      makeToken(donorId, 'DONOR')
    );
    assert.equal(authRes.status, 200);
    assert.equal(authRes.body.success, true);
    const data = authRes.body.data as {
      reply: string;
      action: string;
      route: string | null;
    };
    assert.equal(data.action, 'NAVIGATE');
    assert.equal(data.route, '/donor');
  });

  test('3 & 4. Rejects empty message (400) and oversized message (400)', async () => {
    const userId = new Types.ObjectId();
    mockAuthUser(userId, 'DONOR');
    const token = makeToken(userId, 'DONOR');

    const emptyRes = await postChatbot({ message: '   ', history: [] }, token);
    assert.equal(emptyRes.status, 400);

    const oversizedRes = await postChatbot(
      { message: 'a'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1), history: [] },
      token
    );
    assert.equal(oversizedRes.status, 400);
  });

  test('5. Parses Groq Qwen response even when <think> tags wrap JSON', async () => {
    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: `<think>Considering restaurant routes...</think>\n{"reply":"You can publish surplus food from Create Offer.","action":"NAVIGATE","route":"/restaurant/offers/new"}`,
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await postChatbot(
      { message: 'How do I publish surplus food?', history: [] },
      makeToken(restId, 'RESTAURANT_REPRESENTATIVE')
    );
    assert.equal(res.status, 200);
    const data = res.body.data as {
      reply: string;
      action: string;
      route: string | null;
    };
    assert.equal(data.action, 'NAVIGATE');
    assert.equal(data.route, '/restaurant/offers/new');
  });

  test('6. Handles Groq timeout with 504 and friendly fallback message', async () => {
    const instId = new Types.ObjectId();
    mockAuthUser(instId, 'INSTITUTION_REPRESENTATIVE');

    globalThis.fetch = (async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    }) as typeof fetch;

    const res = await postChatbot(
      { message: 'How do I publish a need?', history: [] },
      makeToken(instId, 'INSTITUTION_REPRESENTATIVE')
    );
    assert.equal(res.status, 504);
    assert.match(String(res.body.message ?? ''), /trouble connecting right now/i);
  });

  test('7. Handles invalid/malformed model JSON response with 502 and fallback', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'NOT VALID JSON AT ALL' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await postChatbot(
      { message: 'What eligibility requirements apply?', history: [] },
      makeToken(donorId, 'DONOR')
    );
    assert.equal(res.status, 502);
    assert.match(String(res.body.message ?? ''), /trouble connecting right now/i);
  });

  test('8. Rejects/strips unauthorized route suggestions from model output', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Try visiting the admin verification panel.',
                  action: 'NAVIGATE',
                  route: '/admin/verification',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await postChatbot(
      { message: 'Approve an institution', history: [] },
      makeToken(donorId, 'DONOR')
    );
    assert.equal(res.status, 200);
    const data = res.body.data as {
      reply: string;
      action: string;
      route: string | null;
    };
    assert.equal(data.action, 'ANSWER');
    assert.equal(data.route, null);
    assert.match(data.reply, /cannot open that page/i);
  });

  test('9. Sends role-specific system context to Groq', async () => {
    const instId = new Types.ObjectId();
    mockAuthUser(instId, 'INSTITUTION_REPRESENTATIVE');

    let capturedSystemPrompt = '';
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      capturedSystemPrompt = parsed.messages?.[0]?.content ?? '';
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Use Incoming Contributions to review pledges.',
                  action: 'NAVIGATE',
                  route: '/institution/donations',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const res = await postChatbot(
      { message: 'How do I manage contributions?', history: [] },
      makeToken(instId, 'INSTITUTION_REPRESENTATIVE')
    );
    assert.equal(res.status, 200);
    assert.match(capturedSystemPrompt, /INSTITUTION_REPRESENTATIVE/);
    assert.match(capturedSystemPrompt, /\/institution\/donations/);
  });

  test('10. Enforces per-user rate limiting (429)', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    // Fill up 20 requests in the current window
    for (let i = 0; i < 20; i += 1) {
      enforceChatbotRateLimit(donorId.toString());
    }

    const limitedRes = await postChatbot({ message: 'One more', history: [] }, token);
    assert.equal(limitedRes.status, 429);
  });

  test('11. Supports FILL_FORM autofill, missing-field detection, and progressive filling', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: "I've filled in Rice and 20 kg. What is your pickup location?",
                  action: 'FILL_FORM',
                  route: '/donor?action=donate',
                  formId: 'donor_direct_offer',
                  fieldUpdates: [
                    { field: 'directCategory', value: 'FOOD' },
                    { field: 'directItemName', value: 'Rice' },
                    { field: 'directQuantity', value: 20 },
                    { field: 'directUnit', value: 'kg' },
                  ],
                  missingFields: ['directMethod'],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await postChatbot(
      {
        message: 'I want to donate 20 kg of rice',
        history: [],
        context: {
          currentRoute: '/donor',
          activeFormId: null,
          formValues: {},
        },
      },
      token
    );

    assert.equal(res.status, 200);
    const data = res.body.data as {
      action: string;
      route: string | null;
      formId: string | null;
      fieldUpdates: Array<{ field: string; value: unknown }>;
      missingFields: string[];
    };
    assert.equal(data.action, 'FILL_FORM');
    assert.equal(data.route, '/donor?action=donate');
    assert.equal(data.formId, 'donor_direct_offer');
    assert.equal(data.fieldUpdates.length, 4);
    assert.ok(data.missingFields.includes('directMethod'));
  });

  test('12. Rejects invalid field values (negative quantity) and protects manual edits during FILL_FORM', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Updated your donation.',
                  action: 'FILL_FORM',
                  route: '/donor?action=donate',
                  formId: 'donor_direct_offer',
                  fieldUpdates: [
                    { field: 'directQuantity', value: -10 },
                    { field: 'directItemName', value: 'Wheat' },
                    { field: 'directUnit', value: 'kg' },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await postChatbot(
      {
        message: 'Donate -10 kg',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          formValues: { directItemName: 'Rice' },
          manuallyEditedFields: ['directItemName'],
        },
      },
      token
    );

    assert.equal(res.status, 200);
    const data = res.body.data as {
      fieldUpdates: Array<{ field: string; value: unknown }>;
      rejectedFields: Array<{ field: string; reason: string }>;
    };
    assert.deepEqual(data.fieldUpdates, [{ field: 'directUnit', value: 'kg' }]);
    assert.equal(data.rejectedFields.length, 2);
    assert.equal(data.rejectedFields[0].field, 'directQuantity');
    assert.equal(data.rejectedFields[1].field, 'directItemName');
  });

  test('13. Allows UPDATE_FIELD to modify a field and blocks cross-role form access', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    // Donor attempting to fill institution_create_need is blocked
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Attempting institution need.',
                  action: 'FILL_FORM',
                  route: '/institution/requests/new',
                  formId: 'institution_create_need',
                  fieldUpdates: [{ field: 'title', value: 'Rice Need' }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const blockedRes = await postChatbot(
      { message: 'Create an institution need', history: [] },
      token
    );
    assert.equal(blockedRes.status, 200);
    const blockedData = blockedRes.body.data as {
      action: string;
      route: string | null;
      formId: string | null;
      fieldUpdates: unknown[];
    };
    assert.equal(blockedData.route, null);
    assert.equal(blockedData.formId, null);
    assert.equal(blockedData.fieldUpdates.length, 0);

    // Explicit UPDATE_FIELD on donor_direct_offer updates quantity
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Changed quantity to 25 kg.',
                  action: 'UPDATE_FIELD',
                  formId: 'donor_direct_offer',
                  fieldUpdates: [{ field: 'directQuantity', value: 25 }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const updateRes = await postChatbot(
      {
        message: 'Change quantity to 25 kg',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          formValues: { directItemName: 'Rice', directQuantity: 20, directUnit: 'kg' },
          manuallyEditedFields: ['directQuantity'],
        },
      },
      token
    );
    assert.equal(updateRes.status, 200);
    const updateData = updateRes.body.data as {
      action: string;
      fieldUpdates: Array<{ field: string; value: unknown }>;
    };
    assert.equal(updateData.action, 'UPDATE_FIELD');
    assert.deepEqual(updateData.fieldUpdates, [{ field: 'directQuantity', value: 25 }]);
  });

  test('14. Supports CANCEL_ACTION without returning field updates', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Cancelled the form autofill session.',
                  action: 'CANCEL_ACTION',
                  formId: 'donor_direct_offer',
                  fieldUpdates: [{ field: 'directQuantity', value: 99 }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await postChatbot(
      {
        message: 'Cancel this form',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
        },
      },
      token
    );
    assert.equal(res.status, 200);
    const data = res.body.data as {
      action: string;
      fieldUpdates: unknown[];
    };
    assert.equal(data.action, 'CANCEL_ACTION');
    assert.equal(data.fieldUpdates.length, 0);
  });
});
