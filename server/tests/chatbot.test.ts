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
process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
process.env.OLLAMA_MODEL = 'qwen3:4b';
process.env.GROQ_API_KEY = 'test-groq-api-key-not-real';
process.env.GROQ_MODEL = 'qwen/qwen3-32b';
process.env.MITHI_TTS_URL = 'http://127.0.0.1:8001';

import { createApp } from '../src/app';
import {
  generateCompletionWithFallback,
  requestOllamaCompletion,
  warmUpOllamaModel,
} from '../src/features/chatbot/aiProvider.service';
import {
  enforceChatbotRateLimit,
  generateChatbotReply,
  resetChatbotRateLimiter,
  sanitizeAndValidateModelOutput,
} from '../src/features/chatbot/chatbot.service';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  MAX_TTS_TEXT_LENGTH,
} from '../src/features/chatbot/chatbot.validator';
import { extractDateTimeUpdates } from '../src/features/chatbot/dateTimeParser';
import { resetTtsRateLimiter } from '../src/features/chatbot/tts.service';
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

async function postTts(
  body: unknown,
  token?: string
): Promise<{
  status: number;
  contentType: string | null;
  ttsMsHeader: string | null;
  bytes: Uint8Array;
  jsonBody?: Record<string, unknown>;
}> {
  const res = await originalFetch(`${baseUrl}/api/chatbot/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const contentType = res.headers.get('content-type');
  const ttsMsHeader = res.headers.get('x-tts-ms');
  const buf = new Uint8Array(await res.arrayBuffer());
  let jsonBody: Record<string, unknown> | undefined;
  if (contentType?.includes('application/json')) {
    jsonBody = JSON.parse(Buffer.from(buf).toString('utf8')) as Record<
      string,
      unknown
    >;
  }
  return { status: res.status, contentType, ttsMsHeader, bytes: buf, jsonBody };
}

function mockOllamaJson(payload: Record<string, unknown>) {
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        message: { content: JSON.stringify(payload) },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;
}

function mockAllLlmsDown() {
  globalThis.fetch = (async () => {
    throw new Error('ECONNREFUSED');
  }) as typeof fetch;
}

describe('HRIDAYA AI Assistant Navigation, Guidance, Form Updates & State Management', () => {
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
    resetTtsRateLimiter();
    mock.restoreAll();
  });

  test('Auth & Role Guard: rejects unauthenticated (401) and ADMIN (403)', async () => {
    const unauth = await postChatbot({ message: 'Hello', history: [] });
    assert.equal(unauth.status, 401);

    const adminId = new Types.ObjectId();
    mockAuthUser(adminId, 'ADMIN');
    const adminRes = await postChatbot(
      { message: 'Hello', history: [] },
      makeToken(adminId, 'ADMIN')
    );
    assert.equal(adminRes.status, 403);
  });

  test('NAVIGATION (Donor): History, My Donations/Contributions, Explore Requests, Community, Dashboard, Profile, Donate, Celebrate (works offline from LLMs)', async () => {
    mockAllLlmsDown();
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    const cases: Array<[string, string]> = [
      ['Go to my donation history.', '/donor?tab=giving'],
      ['Show my donations.', '/donor?tab=giving'],
      ['Where can I see my contributions?', '/donor?tab=giving'],
      ['Go to my food donations.', '/donor?tab=giving'],
      ['Explore available requests.', '/donor?tab=explore'],
      ['Show institutional needs.', '/donor?tab=explore'],
      ['Show nearby institutions.', '/donor?tab=explore'],
      ['Open community drives.', '/donor?tab=community'],
      ['Take me to my profile.', '/donor?tab=profile'],
      ['Open my dashboard.', '/donor'],
      ['Open celebrate with purpose.', '/donor?action=occasion'],
      ['Open the donation form.', '/donor?action=donate'],
    ];

    for (const [message, expectedRoute] of cases) {
      const res = await postChatbot({ message, history: [] }, token);
      assert.equal(res.status, 200, `Expected 200 for "${message}"`);
      const data = res.body.data as any;
      assert.equal(data.action, 'NAVIGATE', `Expected NAVIGATE for "${message}"`);
      assert.equal(
        data.route,
        expectedRoute,
        `Expected ${expectedRoute} for "${message}", got ${data.route}`
      );
      assert.equal(data.provider, 'deterministic');
    }
  });

  test('NAVIGATION (Restaurant & Institution): All role-specific dashboard tabs and routes', async () => {
    mockAllLlmsDown();

    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');
    const restToken = makeToken(restId, 'RESTAURANT_REPRESENTATIVE');

    const restCases: Array<[string, string]> = [
      ['Open my dashboard.', '/restaurant'],
      ['Explore available requests.', '/restaurant/explore'],
      ['Show institutional needs.', '/restaurant/explore'],
      ['Search matching requests.', '/restaurant/search'],
      ['Open surplus food form.', '/restaurant/offers/new'],
      ['Go to my food donations.', '/restaurant/donations'],
      ['Show my donations.', '/restaurant/donations'],
      ['Go to my donation history.', '/restaurant/history'],
      ['Show pickup updates.', '/restaurant/updates'],
      ['Take me to my profile.', '/restaurant/profile'],
      ['Check my verification status.', '/restaurant/status'],
    ];

    for (const [message, expectedRoute] of restCases) {
      const res = await postChatbot({ message, history: [] }, restToken);
      assert.equal(res.status, 200);
      const data = res.body.data as any;
      assert.equal(data.action, 'NAVIGATE', `Restaurant NAVIGATE failed for "${message}"`);
      assert.equal(
        data.route,
        expectedRoute,
        `Restaurant expected ${expectedRoute} for "${message}", got ${data.route}`
      );
    }

    const instId = new Types.ObjectId();
    mockAuthUser(instId, 'INSTITUTION_REPRESENTATIVE');
    const instToken = makeToken(instId, 'INSTITUTION_REPRESENTATIVE');

    const instCases: Array<[string, string]> = [
      ['Open my dashboard.', '/institution/dashboard'],
      ['Open my requirements.', '/institution/requests'],
      ['Create a new need.', '/institution/requests/new'],
      ['Show my received donations.', '/institution/donations'],
      ['Where can I see contributions?', '/institution/donations'],
      ['Show incoming food offers.', '/institution/offers'],
      ['Open donation history.', '/institution/history'],
      ['Take me to my profile.', '/institution/profile'],
      ['Check verification status.', '/institution/pending'],
    ];

    for (const [message, expectedRoute] of instCases) {
      const res = await postChatbot({ message, history: [] }, instToken);
      assert.equal(res.status, 200);
      const data = res.body.data as any;
      assert.equal(data.action, 'NAVIGATE', `Institution NAVIGATE failed for "${message}"`);
      assert.equal(
        data.route,
        expectedRoute,
        `Institution expected ${expectedRoute} for "${message}", got ${data.route}`
      );
    }
  });

  test('DONATION GUIDANCE: Cooked rice -> guidance with safety check + carry forward on "Yes"; Raw rice; Books/Clothes non-food', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    // Cooked rice guidance even if LLM is unavailable
    mockAllLlmsDown();
    const cookedGuide = await postChatbot(
      { message: 'I have 5 kg cooked rice. What can I do?', history: [] },
      token
    );
    assert.equal(cookedGuide.status, 200);
    const cgData = cookedGuide.body.data as any;
    assert.equal(cgData.intentCategory, 'DONATION_GUIDANCE');
    assert.equal(cgData.action, 'ANSWER');
    assert.equal(cgData.draftSession.status, 'GUIDANCE_OFFERED');
    assert.equal(cgData.draftSession.collectedValues.directItemName, 'Cooked Rice');
    assert.equal(cgData.draftSession.collectedValues.directQuantity, 5);
    assert.equal(cgData.draftSession.collectedValues.directUnit, 'kg');
    assert.equal(cgData.draftSession.collectedValues._isCookedFood, true);
    assert.match(cgData.message, /cooked food|safety|eligibility/i);
    assert.match(cgData.message, /5 kg|Cooked Rice/i);

    // Agreeing to donate carries forward Cooked Rice & 5 kg and opens donation form
    const agreeRes = await postChatbot(
      {
        message: 'Yes, please open the form',
        history: [{ role: 'assistant', content: cgData.message }],
        context: { draftSession: cgData.draftSession },
      },
      token
    );
    assert.equal(agreeRes.status, 200);
    const agreeData = agreeRes.body.data as any;
    assert.equal(agreeData.intentCategory, 'CREATE_DONATION');
    assert.equal(agreeData.action, 'COLLECT_FORM');
    assert.equal(agreeData.route, '/donor?action=donate');
    assert.equal(agreeData.draftSession.status, 'COLLECTING');
    assert.equal(agreeData.draftSession.collectedValues.directItemName, 'Cooked Rice');
    assert.equal(agreeData.draftSession.collectedValues.directQuantity, 5);
    assert.ok(agreeData.missingFields.includes('_preparedAt'));
    assert.ok(agreeData.missingFields.includes('_availableUntil'));
    assert.ok(agreeData.missingFields.includes('_pickupAddress'));

    // Raw rice guidance
    const rawGuide = await postChatbot(
      { message: 'I have 10 kg raw rice. What can I do?', history: [] },
      token
    );
    assert.equal(rawGuide.status, 200);
    const rgData = rawGuide.body.data as any;
    assert.equal(rgData.intentCategory, 'DONATION_GUIDANCE');
    assert.equal(rgData.draftSession.collectedValues.directItemName, 'Raw Rice');
    assert.equal(rgData.draftSession.collectedValues._isCookedFood, false);

    // Non-food guidance (Clothes & Books)
    const clothesGuide = await postChatbot(
      { message: 'I have 12 winter clothes. What can I do?', history: [] },
      token
    );
    assert.equal(clothesGuide.status, 200);
    assert.equal((clothesGuide.body.data as any).intentCategory, 'DONATION_GUIDANCE');
    assert.equal(
      (clothesGuide.body.data as any).draftSession.collectedValues.directCategory,
      'CLOTHING'
    );

    // Non-food direct donation (Books) does NOT ask for preparation time
    const booksCreate = await postChatbot(
      { message: 'I want to donate 15 story books.', history: [] },
      token
    );
    assert.equal(booksCreate.status, 200);
    const bData = booksCreate.body.data as any;
    assert.equal(bData.intentCategory, 'CREATE_DONATION');
    assert.equal(bData.draftSession.collectedValues.directCategory, 'EDUCATION');
    assert.equal(bData.draftSession.collectedValues.directQuantity, 15);
    assert.equal(bData.draftSession.collectedValues._isCookedFood, false);
    assert.ok(!bData.missingFields.includes('_preparedAt'));
    assert.doesNotMatch(bData.message, /prepared/i);

    // General donation guidance question & general platform question
    mockOllamaJson({
      message: 'You can donate food, groceries, clothes, books, hygiene kits, or medicines.',
      language: 'en',
      intent: 'donation_guidance',
      action: 'ANSWER',
      route: null,
    });
    const genDonate = await postChatbot(
      { message: 'What can I donate on HRIDAYA?', history: [] },
      token
    );
    assert.equal(genDonate.status, 200);
    assert.equal((genDonate.body.data as any).intentCategory, 'DONATION_GUIDANCE');
    assert.equal((genDonate.body.data as any).action, 'ANSWER');

    mockOllamaJson({
      message: 'HRIDAYA connects donors and restaurants with verified institutions.',
      language: 'en',
      intent: 'general_query',
      action: 'ANSWER',
      route: null,
    });
    const howWorks = await postChatbot(
      { message: 'How does HRIDAYA work?', history: [] },
      token
    );
    assert.equal(howWorks.status, 200);
    assert.equal((howWorks.body.data as any).intentCategory, 'GENERAL_QUERY');
    assert.equal((howWorks.body.data as any).action, 'ANSWER');
  });

  test('CREATE_DONATION: "I want to donate 5 kg of rice." navigates and asks only missing essential fields', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    const res = await postChatbot(
      { message: 'I want to donate 5 kg of rice.', history: [] },
      token
    );
    assert.equal(res.status, 200);
    const data = res.body.data as any;
    assert.equal(data.intentCategory, 'CREATE_DONATION');
    assert.equal(data.action, 'COLLECT_FORM');
    assert.equal(data.route, '/donor?action=donate');
    assert.equal(data.formId, 'donor_direct_offer');
    assert.equal(data.draftSession.collectedValues.directItemName, 'Rice');
    assert.equal(data.draftSession.collectedValues.directQuantity, 5);
    assert.equal(data.draftSession.collectedValues.directUnit, 'kg');
    assert.ok(!data.missingFields.includes('directItemName'));
    assert.ok(!data.missingFields.includes('directQuantity'));
    assert.ok(data.missingFields.includes('_pickupAddress'));
    assert.ok(!data.missingFields.includes('_preparedAt'));
  });

  test('FORM UPDATES (UPDATE_FORM): quantity, item, address, preparedAt, availableUntil, multi-field, invalid, ambiguous, protected fields', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    const baseDraft = {
      formId: 'donor_direct_offer',
      mode: 'GUIDED' as const,
      status: 'READY_FOR_CONFIRMATION' as const,
      collectedValues: {
        directCategory: 'FOOD',
        directItemName: 'Cooked Rice',
        directQuantity: 5,
        directUnit: 'kg',
        _isCookedFood: true,
        _preparedAt: '7 AM today',
        _availableUntil: '5 PM today',
        _pickupAddress: 'Guntur',
      },
    };

    // 1. Change quantity to 10 kg
    const q1 = await postChatbot(
      {
        message: 'Change quantity to 10 kg.',
        history: [],
        context: { draftSession: baseDraft },
      },
      token
    );
    assert.equal(q1.status, 200);
    assert.equal((q1.body.data as any).intentCategory, 'UPDATE_FORM');
    assert.equal((q1.body.data as any).draftSession.collectedValues.directQuantity, 10);
    assert.equal((q1.body.data as any).draftSession.collectedValues.directItemName, 'Cooked Rice');
    assert.equal((q1.body.data as any).draftSession.collectedValues._pickupAddress, 'Guntur');

    // 2. "Actually, I want to donate 15 kg." on active draft updates quantity without resetting
    const q2 = await postChatbot(
      {
        message: 'Actually, I want to donate 15 kg.',
        history: [],
        context: { draftSession: (q1.body.data as any).draftSession },
      },
      token
    );
    assert.equal(q2.status, 200);
    assert.equal((q2.body.data as any).draftSession.collectedValues.directQuantity, 15);
    assert.equal((q2.body.data as any).draftSession.collectedValues._pickupAddress, 'Guntur');

    // 3. Update item to wheat
    const itemUpd = await postChatbot(
      {
        message: 'Update the item to wheat.',
        history: [],
        context: { draftSession: (q2.body.data as any).draftSession },
      },
      token
    );
    assert.equal(itemUpd.status, 200);
    assert.equal((itemUpd.body.data as any).intentCategory, 'UPDATE_FORM');
    assert.equal((itemUpd.body.data as any).draftSession.collectedValues.directItemName, 'Wheat');
    assert.equal((itemUpd.body.data as any).draftSession.collectedValues.directQuantity, 15);

    // 4. Preparation time was 8 AM -> updates _preparedAt ONLY, preserves _availableUntil!
    const prepUpd = await postChatbot(
      {
        message: 'Preparation time was 8 AM.',
        history: [],
        context: { draftSession: baseDraft },
      },
      token
    );
    assert.equal(prepUpd.status, 200);
    assert.equal((prepUpd.body.data as any).intentCategory, 'UPDATE_FORM');
    assert.match(String((prepUpd.body.data as any).draftSession.collectedValues._preparedAt), /8(?::00)?\s*AM/i);
    assert.equal(
      (prepUpd.body.data as any).draftSession.collectedValues._availableUntil,
      '5 PM today'
    );

    // 5. Available until tomorrow at 6 PM (time-of-day independent future expiry)
    const availUpd = await postChatbot(
      {
        message: 'Available until tomorrow at 6 PM.',
        history: [],
        context: { draftSession: (prepUpd.body.data as any).draftSession },
      },
      token
    );
    assert.equal(availUpd.status, 200);
    assert.equal((availUpd.body.data as any).intentCategory, 'UPDATE_FORM');
    assert.match(String((availUpd.body.data as any).draftSession.collectedValues._availableUntil), /6(?::00)?\s*PM/i);
    assert.match(String((availUpd.body.data as any).draftSession.collectedValues._preparedAt), /8(?::00)?\s*AM/i);

    // 6. Change address to Vijayawada
    const addrUpd = await postChatbot(
      {
        message: 'Change the address to Vijayawada.',
        history: [],
        context: { draftSession: (availUpd.body.data as any).draftSession },
      },
      token
    );
    assert.equal(addrUpd.status, 200);
    assert.equal((addrUpd.body.data as any).intentCategory, 'UPDATE_FORM');
    assert.equal(
      (addrUpd.body.data as any).draftSession.collectedValues._pickupAddress,
      'Vijayawada'
    );

    // 7. Multiple field changes in one message
    const multiUpd = await postChatbot(
      {
        message: 'Change quantity to 12 kg and address to Hyderabad.',
        history: [],
        context: { draftSession: (addrUpd.body.data as any).draftSession },
      },
      token
    );
    assert.equal(multiUpd.status, 200);
    assert.equal((multiUpd.body.data as any).draftSession.collectedValues.directQuantity, 12);
    assert.equal(
      (multiUpd.body.data as any).draftSession.collectedValues._pickupAddress,
      'Hyderabad'
    );

    // 8. Invalid value (-5 kg) rejected politely while preserving valid quantity
    const invalidUpd = await postChatbot(
      {
        message: 'Change quantity to -5 kg.',
        history: [],
        context: { draftSession: (multiUpd.body.data as any).draftSession },
      },
      token
    );
    assert.equal(invalidUpd.status, 200);
    assert.equal((invalidUpd.body.data as any).action, 'ASK_CLARIFICATION');
    assert.equal((invalidUpd.body.data as any).draftSession.collectedValues.directQuantity, 12);
    assert.ok((invalidUpd.body.data as any).rejectedFields.length > 0);

    // 9. Ambiguous update ("Change quantity") asks for clarification
    const ambigUpd = await postChatbot(
      {
        message: 'Change quantity.',
        history: [],
        context: { draftSession: (multiUpd.body.data as any).draftSession },
      },
      token
    );
    assert.equal(ambigUpd.status, 200);
    assert.equal((ambigUpd.body.data as any).action, 'ASK_CLARIFICATION');
    assert.match((ambigUpd.body.data as any).message, /quantity/i);

    // 10. Unsupported / protected field gives specific explanation
    const protUpd = await postChatbot(
      {
        message: 'Update verification status to approved.',
        history: [],
        context: { draftSession: (multiUpd.body.data as any).draftSession },
      },
      token
    );
    assert.equal(protUpd.status, 200);
    assert.equal((protUpd.body.data as any).action, 'NONE');
    assert.match((protUpd.body.data as any).message, /verification status|cannot be modified/i);

    // 11. Updating after CONFIRMED_POPULATED preserves existing collected fields
    const populatedDraft = {
      ...baseDraft,
      status: 'CONFIRMED_POPULATED' as const,
    };
    const postPopUpd = await postChatbot(
      {
        message: 'Change quantity to 20 kg.',
        history: [],
        context: { draftSession: populatedDraft },
      },
      token
    );
    assert.equal(postPopUpd.status, 200);
    assert.equal((postPopUpd.body.data as any).draftSession.collectedValues.directQuantity, 20);
    assert.equal(
      (postPopUpd.body.data as any).draftSession.collectedValues._pickupAddress,
      'Guntur'
    );
  });

  test('INTERRUPTION & STATE MANAGEMENT: Navigate mid-draft, answer general question, return to draft without losing data, then confirm & cancel', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    const activeDraft = {
      formId: 'donor_direct_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      collectedValues: {
        directCategory: 'FOOD',
        directItemName: 'Cooked Rice',
        directQuantity: 10,
        directUnit: 'kg',
        _isCookedFood: true,
        _pickupAddress: 'Vijayawada',
      },
    };

    // Navigation mid-draft interrupts flow BUT preserves draftSession data!
    const navRes = await postChatbot(
      {
        message: 'Take me to my profile.',
        history: [{ role: 'assistant', content: 'Until when will the donation remain available?' }],
        context: { draftSession: activeDraft },
      },
      token
    );
    assert.equal(navRes.status, 200);
    const navData = navRes.body.data as any;
    assert.equal(navData.action, 'NAVIGATE');
    assert.equal(navData.route, '/donor?tab=profile');
    assert.equal(navData.draftSession.formId, 'donor_direct_offer');
    assert.equal(navData.draftSession.collectedValues.directItemName, 'Cooked Rice');
    assert.equal(navData.draftSession.collectedValues.directQuantity, 10);
    assert.equal(navData.draftSession.collectedValues._pickupAddress, 'Vijayawada');

    // General question mid-draft answers question AND preserves draftSession data!
    mockOllamaJson({
      message: 'Smart matching pairs donations with nearby verified institutions.',
      language: 'en',
      intent: 'general_query',
      action: 'ANSWER',
      route: null,
    });
    const genRes = await postChatbot(
      {
        message: 'What is smart matching?',
        history: [],
        context: { draftSession: navData.draftSession },
      },
      token
    );
    assert.equal(genRes.status, 200);
    const genData = genRes.body.data as any;
    assert.equal(genData.intentCategory, 'GENERAL_QUERY');
    assert.equal(genData.action, 'ANSWER');
    assert.equal(genData.draftSession.collectedValues.directItemName, 'Cooked Rice');
    assert.equal(genData.draftSession.collectedValues.directQuantity, 10);

    // Returning to the draft resumes collection cleanly with preserved fields!
    const resumeRes = await postChatbot(
      {
        message: 'Return to my donation draft.',
        history: [],
        context: { draftSession: genData.draftSession },
      },
      token
    );
    assert.equal(resumeRes.status, 200);
    const resumeData = resumeRes.body.data as any;
    assert.equal(resumeData.action, 'COLLECT_FORM');
    assert.equal(resumeData.route, '/donor?action=donate');
    assert.equal(resumeData.draftSession.collectedValues.directItemName, 'Cooked Rice');
    assert.equal(resumeData.draftSession.collectedValues.directQuantity, 10);
    assert.equal(resumeData.draftSession.collectedValues._pickupAddress, 'Vijayawada');

    // Cancel clears draft
    const cancelRes = await postChatbot(
      {
        message: 'Cancel this donation.',
        history: [],
        context: { draftSession: resumeData.draftSession },
      },
      token
    );
    assert.equal(cancelRes.status, 200);
    assert.equal((cancelRes.body.data as any).action, 'CANCEL_ACTION');
    assert.equal((cancelRes.body.data as any).draftSession.status, 'IDLE');
    assert.deepEqual((cancelRes.body.data as any).draftSession.collectedValues, {});
  });

  test('CONFIRMATION & NO AUTO-SUBMIT: Populates real fields only on explicit confirmation', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    const readyDraft = {
      formId: 'donor_direct_offer',
      mode: 'GUIDED' as const,
      status: 'READY_FOR_CONFIRMATION' as const,
      collectedValues: {
        directCategory: 'FOOD',
        directItemName: 'Rice',
        directQuantity: 15,
        directUnit: 'kg',
        _pickupAddress: 'Vijayawada',
        _availableUntil: '8 PM tomorrow',
      },
    };

    const res = await postChatbot(
      {
        message: 'Yes, fill the form',
        history: [],
        context: { draftSession: readyDraft, clientAction: 'CONFIRM_FILL' },
      },
      token
    );
    assert.equal(res.status, 200);
    const data = res.body.data as any;
    assert.equal(data.populateConfirmed, true);
    assert.equal(data.action, 'FILL_FORM');
    assert.equal(data.route, '/donor?action=donate');
    assert.ok(data.fieldUpdates.some((u: any) => u.field === 'directItemName' && u.value === 'Rice'));
    assert.ok(data.fieldUpdates.some((u: any) => u.field === 'directQuantity' && u.value === 15));
    assert.ok(
      data.fieldUpdates.some(
        (u: any) =>
          u.field === 'directDescription' && String(u.value).includes('Vijayawada')
      )
    );
    assert.ok(!data.fieldUpdates.some((u: any) => String(u.field).startsWith('_')));
    assert.match(data.message, /review.*submit/i);
  });

  test('ROLE SECURITY: Blocks cross-role routes for Donor, Restaurant & Institution', async () => {
    mockAllLlmsDown();

    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const donorToken = makeToken(donorId, 'DONOR');

    for (const msg of [
      'Open my requirements',
      'Go to /institution/requests/new',
      'Open /restaurant/offers/new',
      'Open /admin/verification',
    ]) {
      const res = await postChatbot({ message: msg, history: [] }, donorToken);
      assert.equal(res.status, 200);
      assert.equal((res.body.data as any).action, 'NONE');
      assert.equal((res.body.data as any).route, null);
      assert.match((res.body.data as any).message, /permission/i);
    }

    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');
    const restDenied = await postChatbot(
      { message: 'Go to /institution/requests/new', history: [] },
      makeToken(restId, 'RESTAURANT_REPRESENTATIVE')
    );
    assert.equal((restDenied.body.data as any).action, 'NONE');
    assert.equal((restDenied.body.data as any).route, null);

    const instId = new Types.ObjectId();
    mockAuthUser(instId, 'INSTITUTION_REPRESENTATIVE');
    const instDenied = await postChatbot(
      { message: 'Open /restaurant/offers/new', history: [] },
      makeToken(instId, 'INSTITUTION_REPRESENTATIVE')
    );
    assert.equal((instDenied.body.data as any).action, 'NONE');
    assert.equal((instDenied.body.data as any).route, null);
  });

  test('MULTILINGUAL (Telugu & Hindi): Navigation and Form Filling', async () => {
    mockAllLlmsDown();
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    const teNav = await postChatbot(
      { message: 'నా డొనేషన్ హిస్టరీ చూపించు.', history: [] },
      token
    );
    assert.equal(teNav.status, 200);
    assert.equal((teNav.body.data as any).language, 'te');
    assert.equal((teNav.body.data as any).action, 'NAVIGATE');
    assert.equal((teNav.body.data as any).route, '/donor?tab=giving');

    const hiNav = await postChatbot(
      { message: 'मुझे डोनेशन हिस्ट्री दिखाओ।', history: [] },
      token
    );
    assert.equal(hiNav.status, 200);
    assert.equal((hiNav.body.data as any).language, 'hi');
    assert.equal((hiNav.body.data as any).action, 'NAVIGATE');
    assert.equal((hiNav.body.data as any).route, '/donor?tab=giving');

    const teDonate = await postChatbot(
      { message: 'నేను 10 కిలోల బియ్యం దానం చేయాలనుకుంటున్నాను.', history: [] },
      token
    );
    assert.equal(teDonate.status, 200);
    assert.equal((teDonate.body.data as any).language, 'te');
    assert.equal((teDonate.body.data as any).intentCategory, 'CREATE_DONATION');
    assert.equal((teDonate.body.data as any).route, '/donor?action=donate');
    assert.equal((teDonate.body.data as any).draftSession.collectedValues.directQuantity, 10);

    const hiDonate = await postChatbot(
      { message: 'मैं 10 किलो चावल दान करना चाहता हूँ।', history: [] },
      token
    );
    assert.equal(hiDonate.status, 200);
    assert.equal((hiDonate.body.data as any).language, 'hi');
    assert.equal((hiDonate.body.data as any).intentCategory, 'CREATE_DONATION');
    assert.equal((hiDonate.body.data as any).route, '/donor?action=donate');
    assert.equal((hiDonate.body.data as any).draftSession.collectedValues.directQuantity, 10);
  });

  test('Mode B Autonomous Defaults, Restaurant Surplus Offer, Qwen->Groq Fallback, Mithi TTS & Limits', async () => {
    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');
    const restToken = makeToken(restId, 'RESTAURANT_REPRESENTATIVE');

    // Restaurant full surplus food extraction
    const restFull = await postChatbot(
      {
        message:
          'I want to donate 10 kg of freshly prepared rice from my restaurant, available until 8 PM tomorrow at Vijayawada.',
        history: [],
      },
      restToken
    );
    assert.equal(restFull.status, 200);
    const rData = restFull.body.data as any;
    assert.equal(rData.formId, 'restaurant_food_offer');
    assert.equal(rData.draftSession.collectedValues.itemName, 'Rice');
    assert.equal(rData.draftSession.collectedValues.quantity, 10);
    assert.equal(rData.draftSession.collectedValues.unit, 'Kg');
    assert.equal(rData.draftSession.collectedValues.pickupAddress, 'Vijayawada');
    assert.ok(rData.draftSession.collectedValues.preparedAt);
    assert.ok(rData.draftSession.collectedValues.availableUntil);
    assert.equal(rData.action, 'CONFIRM_FILL');

    // Mode B preserves profile pickupAddress
    const autoRes = await postChatbot(
      {
        message: 'Fill the donation form on your own',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          formValues: { pickupAddress: '12 MG Road, Vijayawada' },
        },
      },
      restToken
    );
    assert.equal(autoRes.status, 200);
    assert.equal(
      (autoRes.body.data as any).draftSession.collectedValues.pickupAddress,
      '12 MG Road, Vijayawada'
    );

    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const donorToken = makeToken(donorId, 'DONOR');

    // Qwen -> Groq fallback
    globalThis.fetch = (async (url: unknown) => {
      if (String(url).includes('11434')) {
        throw new Error('ECONNREFUSED');
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  message: 'HRIDAYA connects donors with verified institutions.',
                  language: 'en',
                  intent: 'general_query',
                  action: 'ANSWER',
                  route: null,
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const groqRes = await postChatbot(
      { message: 'What is HRIDAYA?', history: [] },
      donorToken
    );
    assert.equal(groqRes.status, 200);
    assert.equal((groqRes.body.data as any).provider, 'groq');

    // TTS failure returns 503 cleanly without breaking chatbot text
    mockAllLlmsDown();
    const ttsFail = await postTts({ text: 'Hello', language: 'en' }, donorToken);
    assert.equal(ttsFail.status, 503);

    const badChat = await postChatbot(
      { message: 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1), history: [] },
      donorToken
    );
    assert.equal(badChat.status, 400);

    const badTts = await postTts(
      { text: 'x'.repeat(MAX_TTS_TEXT_LENGTH + 1), language: 'en' },
      donorToken
    );
    assert.equal(badTts.status, 400);

    resetChatbotRateLimiter();
    for (let i = 0; i < 25; i += 1) {
      enforceChatbotRateLimit(donorId.toString());
    }
    const rateLimited = await postChatbot(
      { message: 'What is HRIDAYA?', history: [] },
      donorToken
    );
    assert.equal(rateLimited.status, 429);
  });

  test('BUG 1 FIX: Consistent direct donation form navigation across all variations (EN/HI/TE) & role block', async () => {
    mockAllLlmsDown();
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const donorToken = makeToken(donorId, 'DONOR');

    const navVariations: Array<[string, string[]]> = [
      ['Take me to the donation form.', ['NAVIGATE']],
      ['Open donation form.', ['NAVIGATE']],
      ['Go to donate page.', ['NAVIGATE']],
      ['Open the donation page.', ['NAVIGATE']],
      ['Navigate to donation creation.', ['NAVIGATE']],
      ['Start a new donation.', ['NAVIGATE']],
      ['Let me add a donation.', ['NAVIGATE']],
      ['मुझे डोनेशन फ़ॉर्म पर ले चलो।', ['NAVIGATE']],
      ['విరాళం ఫారమ్ తెరవండి.', ['NAVIGATE']],
      ['I want to donate.', ['COLLECT_FORM', 'NAVIGATE']],
      ['I want to create a donation.', ['COLLECT_FORM', 'NAVIGATE']],
      ['I need to donate something.', ['COLLECT_FORM', 'NAVIGATE']],
    ];

    for (const [message, allowedActions] of navVariations) {
      const res = await postChatbot({ message, history: [] }, donorToken);
      assert.equal(res.status, 200, `Expected 200 for "${message}"`);
      const data = res.body.data as any;
      assert.ok(
        allowedActions.includes(data.action),
        `Expected action in [${allowedActions.join(', ')}] for "${message}", got ${data.action}`
      );
      assert.equal(
        data.route,
        '/donor?action=donate',
        `Expected /donor?action=donate for "${message}", got ${data.route}`
      );
      assert.equal(data.provider, 'deterministic');
    }

    const instId = new Types.ObjectId();
    mockAuthUser(instId, 'INSTITUTION_REPRESENTATIVE');
    const instToken = makeToken(instId, 'INSTITUTION_REPRESENTATIVE');
    const instRes = await postChatbot(
      { message: 'Take me to the donation form.', history: [] },
      instToken
    );
    assert.equal((instRes.body.data as any).action, 'NONE');
    assert.equal((instRes.body.data as any).route, null);
  });

  test('BUG 2 & Section 3 FIX: Full conversation (5kg rice -> 10kg -> 15kg -> Vijayawada -> 20kg -> Yes, fill the form) + Live Mounted Form Patch Emission', async () => {
    mockAllLlmsDown();
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const token = makeToken(donorId, 'DONOR');

    // Step 1: Donate 5 kg rice -> opens /donor?action=donate with Rice & 5 kg
    const s1 = await postChatbot(
      { message: 'I want to donate 5 kg of rice.', history: [] },
      token
    );
    assert.equal(s1.status, 200);
    const d1 = s1.body.data as any;
    assert.equal(d1.route, '/donor?action=donate');
    assert.equal(d1.draftSession.collectedValues.directItemName, 'Rice');
    assert.equal(d1.draftSession.collectedValues.directQuantity, 5);

    // Step 2: With mounted activeFormId='donor_direct_offer', "Change the quantity to 10 kg." emits live UPDATE_FIELD fieldUpdates!
    const s2 = await postChatbot(
      {
        message: 'Change the quantity to 10 kg.',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          draftSession: d1.draftSession,
        },
      },
      token
    );
    assert.equal(s2.status, 200);
    const d2 = s2.body.data as any;
    assert.equal(d2.intentCategory, 'UPDATE_FORM');
    assert.equal(d2.action, 'UPDATE_FIELD');
    assert.equal(d2.populateConfirmed, true);
    assert.ok(d2.fieldUpdates.some((u: any) => u.field === 'directQuantity' && u.value === 10));
    assert.equal(d2.draftSession.collectedValues.directItemName, 'Rice');

    // Step 3: "Actually, make it 15 kg." updates ONLY quantity
    const s3 = await postChatbot(
      {
        message: 'Actually, make it 15 kg.',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          draftSession: d2.draftSession,
        },
      },
      token
    );
    assert.equal(s3.status, 200);
    const d3 = s3.body.data as any;
    assert.equal(d3.intentCategory, 'UPDATE_FORM');
    assert.equal(d3.draftSession.collectedValues.directQuantity, 15);
    assert.equal(d3.draftSession.collectedValues.directItemName, 'Rice');

    // Step 4: "Pickup address is Vijayawada." captures address and recomposes directDescription
    const s4 = await postChatbot(
      {
        message: 'Pickup address is Vijayawada.',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          draftSession: d3.draftSession,
        },
      },
      token
    );
    assert.equal(s4.status, 200);
    const d4 = s4.body.data as any;
    assert.equal(d4.intentCategory, 'UPDATE_FORM');
    assert.equal(d4.draftSession.collectedValues._pickupAddress, 'Vijayawada');
    assert.equal(d4.draftSession.collectedValues.directQuantity, 15);
    assert.equal(d4.draftSession.status, 'READY_FOR_CONFIRMATION');
    assert.ok(
      d4.fieldUpdates.some(
        (u: any) => u.field === 'directDescription' && String(u.value).includes('Vijayawada')
      )
    );

    // Step 5: "Change it to 20 kg." updates quantity to 20 WITHOUT losing Rice or Vijayawada!
    const s5 = await postChatbot(
      {
        message: 'Change it to 20 kg.',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          draftSession: d4.draftSession,
        },
      },
      token
    );
    assert.equal(s5.status, 200);
    const d5 = s5.body.data as any;
    assert.equal(d5.intentCategory, 'UPDATE_FORM');
    assert.equal(d5.draftSession.collectedValues.directQuantity, 20);
    assert.equal(d5.draftSession.collectedValues.directItemName, 'Rice');
    assert.equal(d5.draftSession.collectedValues._pickupAddress, 'Vijayawada');
    assert.equal(d5.draftSession.status, 'READY_FOR_CONFIRMATION');

    // Step 6: "Yes, fill the form." confirms full population without auto-submitting
    const s6 = await postChatbot(
      {
        message: 'Yes, fill the form.',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          draftSession: d5.draftSession,
        },
      },
      token
    );
    assert.equal(s6.status, 200);
    const d6 = s6.body.data as any;
    assert.equal(d6.intentCategory, 'FORM_CONFIRMATION');
    assert.equal(d6.action, 'FILL_FORM');
    assert.equal(d6.populateConfirmed, true);
    assert.ok(d6.fieldUpdates.some((u: any) => u.field === 'directItemName' && u.value === 'Rice'));
    assert.ok(d6.fieldUpdates.some((u: any) => u.field === 'directQuantity' && u.value === 20));
    assert.ok(d6.fieldUpdates.some((u: any) => u.field === 'directUnit' && u.value === 'kg'));
    assert.ok(
      d6.fieldUpdates.some(
        (u: any) => u.field === 'directDescription' && String(u.value).includes('Vijayawada')
      )
    );
    assert.doesNotMatch(d6.message, /submitted|completed your donation/i);
  });

  test('EMERGENCY FIELD EXTRACTION FIX: Explicit restaurant food itemName vs foodCategory updates & Section 6 regressions (1-10)', async () => {
    mockAllLlmsDown();
    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');
    const restToken = makeToken(restId, 'RESTAURANT_REPRESENTATIVE');

    const initialRestDraft = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'CONFIRMED_POPULATED' as const,
      collectedValues: {
        itemName: 'Cooked Rice',
        quantity: 10,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
        description: 'Fresh Cooked Rice packed cleanly for lunch distribution.',
        preparedAt: '2026-12-16T08:00',
        availableUntil: '2026-12-16T18:00',
        pickupAddress: '12 MG Road, Vijayawada',
      },
    };

    const sendRestUpdate = (
      message: string,
      draft = initialRestDraft
    ) =>
      postChatbot(
        {
          message,
          history: [],
          context: {
            currentRoute: '/restaurant/offers/new',
            activeFormId: 'restaurant_food_offer',
            formValues: draft.collectedValues,
            draftSession: draft,
          },
        },
        restToken
      );

    // 1, 5, 7, 8: "Change the Food Item Name to Biryani." -> itemName="Biryani" (NEVER "Cooked Meals"),
    // preserves foodCategory, quantity, unit, preparedAt, availableUntil, pickupAddress, AND syncs description!
    const r1 = await sendRestUpdate('Change the Food Item Name to Biryani.');
    assert.equal(r1.status, 200);
    const d1 = r1.body.data as any;
    assert.equal(d1.intentCategory, 'UPDATE_FORM');
    assert.equal(d1.action, 'UPDATE_FIELD');
    assert.equal(d1.populateConfirmed, true);
    assert.ok(
      d1.fieldUpdates.some((u: any) => u.field === 'itemName' && u.value === 'Biryani'),
      `Expected itemName="Biryani", got ${JSON.stringify(d1.fieldUpdates)}`
    );
    assert.ok(
      !d1.fieldUpdates.some((u: any) => u.field === 'foodCategory'),
      'Should not unnecessarily re-emit unchanged foodCategory'
    );
    assert.ok(
      d1.fieldUpdates.some(
        (u: any) =>
          u.field === 'description' &&
          String(u.value).includes('Biryani') &&
          !String(u.value).includes('Cooked Rice')
      ),
      'Description containing old item name should update consistently'
    );
    assert.equal(d1.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(d1.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');
    assert.equal(d1.draftSession.collectedValues.quantity, 10);
    assert.equal(d1.draftSession.collectedValues.unit, 'Kg');
    assert.equal(d1.draftSession.collectedValues.preparedAt, '2026-12-16T08:00');
    assert.equal(d1.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');

    // 2: "Change the item to Chicken Biryani."
    const r2 = await sendRestUpdate('Change the item to Chicken Biryani.', d1.draftSession);
    assert.equal(r2.status, 200);
    const d2 = r2.body.data as any;
    assert.ok(d2.fieldUpdates.some((u: any) => u.field === 'itemName' && u.value === 'Chicken Biryani'));
    assert.equal(d2.draftSession.collectedValues.itemName, 'Chicken Biryani');
    assert.equal(d2.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    // 3: "Change the food item to Vegetable Pulao."
    const r3 = await sendRestUpdate('Change the food item to Vegetable Pulao.', d2.draftSession);
    assert.equal(r3.status, 200);
    const d3 = r3.body.data as any;
    assert.ok(d3.fieldUpdates.some((u: any) => u.field === 'itemName' && u.value === 'Vegetable Pulao'));
    assert.equal(d3.draftSession.collectedValues.itemName, 'Vegetable Pulao');

    // 6: Change category ONLY while preserving itemName ("Vegetable Pulao") -> Packed Food
    const rCatPacked = await sendRestUpdate('Change the food category to Packed Food.', d3.draftSession);
    assert.equal(rCatPacked.status, 200);
    const dCatPacked = rCatPacked.body.data as any;
    assert.equal(dCatPacked.intentCategory, 'UPDATE_FORM');
    assert.equal(dCatPacked.action, 'UPDATE_FIELD');
    assert.ok(dCatPacked.fieldUpdates.some((u: any) => u.field === 'foodCategory' && u.value === 'PACKED_FOOD'));
    assert.ok(!dCatPacked.fieldUpdates.some((u: any) => u.field === 'itemName'));
    assert.equal(dCatPacked.draftSession.collectedValues.itemName, 'Vegetable Pulao');
    assert.equal(dCatPacked.draftSession.collectedValues.foodCategory, 'PACKED_FOOD');

    // 4: "Update the food category to Cooked Meals." -> sets COOKED_MEALS WITHOUT replacing itemName!
    const r4 = await sendRestUpdate('Update the food category to Cooked Meals.', dCatPacked.draftSession);
    assert.equal(r4.status, 200);
    const d4 = r4.body.data as any;
    assert.ok(d4.fieldUpdates.some((u: any) => u.field === 'foodCategory' && u.value === 'COOKED_MEALS'));
    assert.ok(!d4.fieldUpdates.some((u: any) => u.field === 'itemName'));
    assert.equal(d4.draftSession.collectedValues.itemName, 'Vegetable Pulao');
    assert.equal(d4.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    // 9: Update quantity first, THEN update itemName without losing the new quantity!
    const rQty = await sendRestUpdate('Change quantity to 25 kg.', d4.draftSession);
    assert.equal(rQty.status, 200);
    const dQty = rQty.body.data as any;
    assert.equal(dQty.draftSession.collectedValues.quantity, 25);

    const r9 = await sendRestUpdate('Change the food item name to Biryani.', dQty.draftSession);
    assert.equal(r9.status, 200);
    const d9 = r9.body.data as any;
    assert.ok(d9.fieldUpdates.some((u: any) => u.field === 'itemName' && u.value === 'Biryani'));
    assert.equal(d9.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(d9.draftSession.collectedValues.quantity, 25);
    assert.equal(d9.draftSession.collectedValues.preparedAt, '2026-12-16T08:00');

    // 10a: Ambiguous category change ("Keep the item Biryani but change its category.") asks clarification without altering itemName or foodCategory
    const rAmbig = await sendRestUpdate('Keep the item Biryani but change its category.', d9.draftSession);
    assert.equal(rAmbig.status, 200);
    const dAmbig = rAmbig.body.data as any;
    assert.equal(dAmbig.action, 'ASK_CLARIFICATION');
    assert.deepEqual(dAmbig.fieldUpdates, []);
    assert.match(dAmbig.message, /COOKED_MEALS|PACKED_FOOD|RAW_INGREDIENTS/);
    assert.equal(dAmbig.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(dAmbig.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    // 10b: Invalid category change rejected with supported enums
    const rInvalid = await sendRestUpdate('Update the food category to Electronics.', d9.draftSession);
    assert.equal(rInvalid.status, 200);
    const dInvalid = rInvalid.body.data as any;
    assert.equal(dInvalid.action, 'ASK_CLARIFICATION');
    assert.ok(dInvalid.rejectedFields.length > 0);
    assert.match(dInvalid.message, /Unsupported category/i);
    assert.equal(dInvalid.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');
    assert.equal(dInvalid.draftSession.collectedValues.itemName, 'Biryani');
  });

  test('EMERGENCY REPAIR: Food item vs category separation, guidance-to-form transfer (TEST A-G) & restaurant offer creation navigation', async () => {
    mockAllLlmsDown();
    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');
    const restToken = makeToken(restId, 'RESTAURANT_REPRESENTATIVE');

    // Initial creation food entity extraction: "I want to donate 10 kg Biryani." -> itemName="Biryani" (NEVER "Cooked Meals")
    const donateBiryani = await postChatbot(
      { message: 'I want to donate 10 kg Biryani.', history: [] },
      restToken
    );
    assert.equal(donateBiryani.status, 200);
    const dbData = donateBiryani.body.data as any;
    assert.equal(dbData.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(dbData.draftSession.collectedValues.quantity, 10);
    assert.equal(dbData.draftSession.collectedValues.unit, 'Kg');
    assert.equal(dbData.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    // Section 1 messages: "I want to offer 20 plates of Idli." & "Change only the item name to Biryani."
    const offerIdli = await postChatbot(
      { message: 'I want to offer 20 plates of Idli.', history: [] },
      restToken
    );
    assert.equal(offerIdli.status, 200);
    assert.equal((offerIdli.body.data as any).draftSession.collectedValues.itemName, 'Idli');
    assert.equal((offerIdli.body.data as any).draftSession.collectedValues.quantity, 20);
    assert.equal((offerIdli.body.data as any).draftSession.collectedValues.unit, 'Meals');
    assert.equal((offerIdli.body.data as any).draftSession.collectedValues._requestedUnitLabel, 'plates');
    assert.equal((offerIdli.body.data as any).draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    const onlyItem = await postChatbot(
      {
        message: 'Change only the item name to Biryani.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          draftSession: (offerIdli.body.data as any).draftSession,
        },
      },
      restToken
    );
    assert.equal(onlyItem.status, 200);
    assert.equal((onlyItem.body.data as any).draftSession.collectedValues.itemName, 'Biryani');
    assert.equal((onlyItem.body.data as any).draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    const chapatiUpd = await postChatbot(
      {
        message: 'Change the item to Chapati.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          draftSession: (onlyItem.body.data as any).draftSession,
        },
      },
      restToken
    );
    assert.equal(chapatiUpd.status, 200);
    assert.equal((chapatiUpd.body.data as any).draftSession.collectedValues.itemName, 'Chapati');

    // TEST B: "I have 5 kg Chicken Biryani."
    const testB = await postChatbot(
      { message: 'I have 5 kg Chicken Biryani. I want to donate.', history: [] },
      restToken
    );
    assert.equal(testB.status, 200);
    assert.equal((testB.body.data as any).draftSession.collectedValues.itemName, 'Chicken Biryani');
    assert.equal((testB.body.data as any).draftSession.collectedValues.quantity, 5);
    assert.equal((testB.body.data as any).draftSession.collectedValues.unit, 'Kg');
    assert.equal((testB.body.data as any).draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    // TEST C: "I have 20 plates of Idli. I want to donate."
    const testC = await postChatbot(
      { message: 'I have 20 plates of Idli. I want to donate.', history: [] },
      restToken
    );
    assert.equal(testC.status, 200);
    assert.equal((testC.body.data as any).draftSession.collectedValues.itemName, 'Idli');
    assert.equal((testC.body.data as any).draftSession.collectedValues.quantity, 20);
    assert.equal((testC.body.data as any).draftSession.collectedValues.unit, 'Meals');
    assert.equal((testC.body.data as any).draftSession.collectedValues._requestedUnitLabel, 'plates');
    assert.equal((testC.body.data as any).draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    // TEST D: "I have 10 kg raw rice. What can I do?" -> Raw Rice, RAW_INGREDIENTS, NOT cooked food
    const testD = await postChatbot(
      { message: 'I have 10 kg raw rice. What can I do?', history: [] },
      restToken
    );
    assert.equal(testD.status, 200);
    const tdData = testD.body.data as any;
    assert.equal(tdData.intentCategory, 'DONATION_GUIDANCE');
    assert.equal(tdData.draftSession.collectedValues.itemName, 'Raw Rice');
    assert.equal(tdData.draftSession.collectedValues.foodCategory, 'RAW_INGREDIENTS');
    assert.equal(tdData.draftSession.collectedValues._isCookedFood, false);

    // TEST A: "I have 10 kg of Biryani. What can I do with it?" -> "Yes, open the form."
    const testA1 = await postChatbot(
      { message: 'I have 10 kg of Biryani. What can I do with it?', history: [] },
      restToken
    );
    assert.equal(testA1.status, 200);
    const ta1 = testA1.body.data as any;
    assert.equal(ta1.intentCategory, 'DONATION_GUIDANCE');
    assert.equal(ta1.draftSession.formId, 'restaurant_food_offer');
    assert.equal(ta1.draftSession.sourceIntent, 'DONATION_GUIDANCE');
    assert.equal(ta1.draftSession.status, 'GUIDANCE_OFFERED');
    assert.equal(ta1.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(ta1.draftSession.collectedValues.quantity, 10);
    assert.equal(ta1.draftSession.collectedValues.unit, 'Kg');
    assert.equal(ta1.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    const testA2 = await postChatbot(
      {
        message: 'Yes, open the form.',
        history: [{ role: 'assistant', content: ta1.message }],
        context: { draftSession: ta1.draftSession },
      },
      restToken
    );
    assert.equal(testA2.status, 200);
    const ta2 = testA2.body.data as any;
    assert.equal(ta2.action, 'COLLECT_FORM');
    assert.equal(ta2.route, '/restaurant/offers/new');
    assert.equal(ta2.populateConfirmed, true);
    assert.ok(ta2.fieldUpdates.some((u: any) => u.field === 'itemName' && u.value === 'Biryani'));
    assert.ok(ta2.fieldUpdates.some((u: any) => u.field === 'quantity' && u.value === 10));
    assert.ok(ta2.fieldUpdates.some((u: any) => u.field === 'unit' && u.value === 'Kg'));
    assert.ok(ta2.fieldUpdates.some((u: any) => u.field === 'foodCategory' && u.value === 'COOKED_MEALS'));
    assert.ok(!ta2.missingFields.includes('itemName'));
    assert.ok(!ta2.missingFields.includes('quantity'));

    // TEST E: Follow guidance acceptance with preparation time & available until -> preserved & live-patched, asks only pickupAddress
    const testE3 = await postChatbot(
      {
        message: 'It was prepared at 8 AM.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          draftSession: ta2.draftSession,
        },
      },
      restToken
    );
    assert.equal(testE3.status, 200);
    const te3 = testE3.body.data as any;
    assert.equal(te3.populateConfirmed, true);
    assert.ok(te3.fieldUpdates.some((u: any) => u.field === 'preparedAt'));
    assert.equal(te3.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(te3.draftSession.collectedValues.quantity, 10);

    const testE4 = await postChatbot(
      {
        message: 'It is available until tomorrow at 6 PM.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          draftSession: te3.draftSession,
        },
      },
      restToken
    );
    assert.equal(testE4.status, 200);
    const te4 = testE4.body.data as any;
    assert.equal(te4.populateConfirmed, true);
    assert.ok(te4.fieldUpdates.some((u: any) => u.field === 'availableUntil'));
    assert.equal(te4.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(te4.draftSession.collectedValues.quantity, 10);
    assert.ok(te4.draftSession.collectedValues.preparedAt);
    assert.ok(te4.missingFields.includes('pickupAddress'));
    assert.ok(!te4.missingFields.includes('itemName'));
    assert.ok(!te4.missingFields.includes('quantity'));

    // TEST F: Guidance -> "Yes, open it." -> "Change quantity to 15 kg."
    const testF2 = await postChatbot(
      {
        message: 'Yes, open it.',
        history: [],
        context: { draftSession: ta1.draftSession },
      },
      restToken
    );
    const tf2 = testF2.body.data as any;
    assert.equal(tf2.route, '/restaurant/offers/new');
    assert.equal(tf2.populateConfirmed, true);

    const testF3 = await postChatbot(
      {
        message: 'Change quantity to 15 kg.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          draftSession: tf2.draftSession,
        },
      },
      restToken
    );
    assert.equal(testF3.status, 200);
    const tf3 = testF3.body.data as any;
    assert.equal(tf3.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(tf3.draftSession.collectedValues.quantity, 15);
    assert.equal(tf3.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');
    assert.ok(tf3.fieldUpdates.some((u: any) => u.field === 'quantity' && u.value === 15));

    // TEST G: Guidance -> "Take me to my profile." -> Navigates to profile AND guidance draft stays recoverable!
    const testG2 = await postChatbot(
      {
        message: 'Take me to my profile.',
        history: [],
        context: { draftSession: ta1.draftSession },
      },
      restToken
    );
    assert.equal(testG2.status, 200);
    const tg2 = testG2.body.data as any;
    assert.equal(tg2.action, 'NAVIGATE');
    assert.equal(tg2.route, '/restaurant/profile');
    assert.equal(tg2.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(tg2.draftSession.collectedValues.quantity, 10);

    const testG3 = await postChatbot(
      {
        message: 'Return to my donation draft.',
        history: [],
        context: { draftSession: tg2.draftSession },
      },
      restToken
    );
    assert.equal(testG3.status, 200);
    const tg3 = testG3.body.data as any;
    assert.equal(tg3.route, '/restaurant/offers/new');
    assert.equal(tg3.populateConfirmed, true);
    assert.ok(tg3.fieldUpdates.some((u: any) => u.field === 'itemName' && u.value === 'Biryani'));
    assert.ok(tg3.fieldUpdates.some((u: any) => u.field === 'quantity' && u.value === 10));

    // Section 8 Navigation Regression: Distinct restaurant routes
    const navCreateOffer = await postChatbot(
      { message: 'Open my food offer creation form.', history: [] },
      restToken
    );
    assert.equal((navCreateOffer.body.data as any).action, 'NAVIGATE');
    assert.equal((navCreateOffer.body.data as any).route, '/restaurant/offers/new');

    const navDonations = await postChatbot(
      { message: 'View food donations.', history: [] },
      restToken
    );
    assert.equal((navDonations.body.data as any).action, 'NAVIGATE');
    assert.equal((navDonations.body.data as any).route, '/restaurant/donations');

    const navProfile = await postChatbot(
      { message: 'Take me to my profile.', history: [] },
      restToken
    );
    assert.equal((navProfile.body.data as any).action, 'NAVIGATE');
    assert.equal((navProfile.body.data as any).route, '/restaurant/profile');
  });

  test('DATE/TIME PARSER (Fixed Clock 2026-12-16 15:03 IST): relative/explicit dates, past prep vs future expiry, cross-validation & draft preservation', async () => {
    // Fixed clock: 16 Dec 2026 15:03 IST (09:33 UTC)
    const fixedNow = new Date('2026-12-16T09:33:00.000Z');
    const restId = new Types.ObjectId().toString();
    const baseDraft = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      collectedValues: {
        itemName: 'Biryani',
        quantity: 10,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
        pickupAddress: '12 MG Road, Vijayawada',
      },
    };

    const callAtFixedClock = (message: string, draft = baseDraft) =>
      generateChatbotReply({
        userId: restId,
        role: 'RESTAURANT_REPRESENTATIVE',
        now: fixedNow,
        input: {
          message,
          history: [],
          context: {
            currentRoute: '/restaurant/offers/new',
            activeFormId: 'restaurant_food_offer',
            timezone: 'Asia/Kolkata',
            draftSession: draft,
          },
        },
      });

    // 1, 2, 7, 8, 13: "Set prepared at today 6:00 AM and available until today 6:00 PM." -> BOTH valid!
    const bothToday = await callAtFixedClock(
      'Set prepared at today 6:00 AM and available until today 6:00 PM.'
    );
    assert.equal(bothToday.draftSession.collectedValues.preparedAt, '2026-12-16T06:00');
    assert.equal(bothToday.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');
    assert.equal(bothToday.populateConfirmed, true);
    assert.ok(bothToday.fieldUpdates.some((u) => u.field === 'preparedAt' && u.value === '2026-12-16T06:00'));
    assert.ok(bothToday.fieldUpdates.some((u) => u.field === 'availableUntil' && u.value === '2026-12-16T18:00'));

    // 3, 4: Tomorrow at 8 AM & Tomorrow at 8 PM
    const tomBoth = await callAtFixedClock(
      'Prepare tomorrow at 8 AM and available until tomorrow at 8 PM.'
    );
    assert.equal(tomBoth.draftSession.collectedValues.preparedAt, '2026-12-17T08:00');
    assert.equal(tomBoth.draftSession.collectedValues.availableUntil, '2026-12-17T20:00');

    // Day after tomorrow & Month name & DD/MM/YYYY & ISO
    const monthExpr = await callAtFixedClock('Available until 16 December 2026 at 6 PM.');
    assert.equal(monthExpr.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');

    const dmyExpr = await callAtFixedClock('Available until 16/12/2026 18:00');
    assert.equal(dmyExpr.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');

    const dmyDashExpr = await callAtFixedClock('Available until 17-12-2026 at 6:00 PM');
    assert.equal(dmyDashExpr.draftSession.collectedValues.availableUntil, '2026-12-17T18:00');

    const isoExpr = await callAtFixedClock('Available until 2026-12-18T18:00');
    assert.equal(isoExpr.draftSession.collectedValues.availableUntil, '2026-12-18T18:00');

    // 9: Availability expiry in the past (today at 2 PM when it is 3:03 PM IST) -> rejected cleanly
    const pastAvail = await callAtFixedClock('Available until today at 2 PM.');
    assert.equal(pastAvail.action, 'ASK_CLARIFICATION');
    assert.ok(pastAvail.rejectedFields.length > 0);
    assert.equal(pastAvail.draftSession.collectedValues.availableUntil, undefined);

    // 10: Expiry earlier than preparation time -> rejected cleanly
    const beforePrep = await callAtFixedClock(
      'Prepare tomorrow at 8 PM and available until tomorrow at 6 AM.'
    );
    assert.equal(beforePrep.action, 'ASK_CLARIFICATION');
    assert.ok(beforePrep.rejectedFields.length > 0);
    assert.equal(beforePrep.draftSession.collectedValues.availableUntil, undefined);

    // 11, 14: Update ONLY preparation time -> preserves availableUntil and all unrelated fields
    const onlyPrep = await callAtFixedClock(
      'Change preparation time to 7 AM.',
      bothToday.draftSession as any
    );
    assert.equal(onlyPrep.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');
    assert.equal(onlyPrep.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');
    assert.equal(onlyPrep.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(onlyPrep.draftSession.collectedValues.quantity, 10);
    assert.equal(onlyPrep.draftSession.collectedValues.pickupAddress, '12 MG Road, Vijayawada');

    // 12, 14: "Change availability until tomorrow at 8 PM." -> updates availableUntil ONLY, keeps preparedAt='2026-12-16T07:00'
    const onlyAvail = await callAtFixedClock(
      'Change availability until tomorrow at 8 PM.',
      onlyPrep.draftSession as any
    );
    assert.equal(onlyAvail.draftSession.collectedValues.availableUntil, '2026-12-17T20:00');
    assert.equal(onlyAvail.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');
    assert.equal(onlyAvail.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(onlyAvail.draftSession.collectedValues.pickupAddress, '12 MG Road, Vijayawada');

    // Ambiguous time target asks clarification
    const ambigTime = await callAtFixedClock('Change time to 6 PM.', onlyAvail.draftSession as any);
    assert.equal(ambigTime.action, 'ASK_CLARIFICATION');
    assert.match(ambigTime.message, /preparation time.*expiry time/i);
  });

  test('AUTOMATIC GUIDED FORM FILLING: Auto-initiation for Restaurant, Donor & Institution, multi-field extraction, manual edit safety & draft resume', async () => {
    const fixedNow = new Date('2026-12-16T09:33:00.000Z');

    // 1. Opening /restaurant/offers/new auto-starts guided conversation (first question: food item)
    const rInit = await generateChatbotReply({
      userId: new Types.ObjectId().toString(),
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'Start guided form filling.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          timezone: 'Asia/Kolkata',
          formValues: { quantity: 25, unit: 'Meals', foodCategory: 'COOKED_MEALS' },
          manuallyEditedFields: [],
          clientAction: 'AUTO_INIT_FORM',
        },
      },
    });
    assert.equal(rInit.formId, 'restaurant_food_offer');
    assert.equal(rInit.action, 'COLLECT_FORM');
    assert.equal(rInit.draftSession.status, 'COLLECTING');
    assert.match(rInit.message, /what food item/i);

    // 2. Opening /donor?action=donate auto-starts guided conversation
    const dInit = await generateChatbotReply({
      userId: new Types.ObjectId().toString(),
      role: 'DONOR',
      now: fixedNow,
      input: {
        message: 'Start guided form filling.',
        history: [],
        context: {
          currentRoute: '/donor?action=donate',
          activeFormId: 'donor_direct_offer',
          timezone: 'Asia/Kolkata',
          clientAction: 'AUTO_INIT_FORM',
        },
      },
    });
    assert.equal(dInit.formId, 'donor_direct_offer');
    assert.equal(dInit.action, 'COLLECT_FORM');
    assert.match(dInit.message, /what item/i);

    // 3. Opening /institution/requests/new auto-starts guided conversation
    const iInit = await generateChatbotReply({
      userId: new Types.ObjectId().toString(),
      role: 'INSTITUTION_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'Start guided form filling.',
        history: [],
        context: {
          currentRoute: '/institution/requests/new',
          activeFormId: 'institution_create_need',
          timezone: 'Asia/Kolkata',
          clientAction: 'AUTO_INIT_FORM',
        },
      },
    });
    assert.equal(iInit.formId, 'institution_create_need');
    assert.equal(iInit.action, 'COLLECT_FORM');
    assert.match(iInit.message, /what item do you need/i);

    // 4 & 7. Existing manual field edits are preserved on AUTO_INIT_FORM without overwriting!
    const rManual = await generateChatbotReply({
      userId: new Types.ObjectId().toString(),
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'Start guided form filling.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          timezone: 'Asia/Kolkata',
          formValues: { itemName: 'Masala Dosa', pickupAddress: '22 Benz Circle, Vijayawada' },
          manuallyEditedFields: ['itemName'],
          draftSession: {
            formId: 'restaurant_food_offer',
            mode: 'GUIDED',
            status: 'COLLECTING',
            collectedValues: { itemName: 'Biryani' },
          },
          clientAction: 'AUTO_INIT_FORM',
        },
      },
    });
    assert.equal(rManual.draftSession.collectedValues.itemName, 'Masala Dosa');
    assert.equal(rManual.draftSession.collectedValues.pickupAddress, '22 Benz Circle, Vijayawada');
    assert.ok(!rManual.fieldUpdates.some((u) => u.field === 'itemName'));

    // 5, 6, 8, 9, 10. Multi-field extraction + date/time + resume + complete without auto-submit
    const multiMsg = await generateChatbotReply({
      userId: 'r-guided-1',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'I have 10 kg of Biryani prepared today at 6 AM and available until 6 PM.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          timezone: 'Asia/Kolkata',
          draftSession: rInit.draftSession,
        },
      },
    });
    assert.equal(multiMsg.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(multiMsg.draftSession.collectedValues.quantity, 10);
    assert.equal(multiMsg.draftSession.collectedValues.unit, 'Kg');
    assert.equal(multiMsg.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');
    assert.equal(multiMsg.draftSession.collectedValues.preparedAt, '2026-12-16T06:00');
    assert.equal(multiMsg.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');
    assert.deepEqual(multiMsg.missingFields, ['pickupAddress']);
    assert.equal(multiMsg.populateConfirmed, true);
    assert.match(multiMsg.message, /pickup address/i);

    // 9. Returning to incomplete form via AUTO_INIT_FORM resumes draft & transfers saved values
    const resumed = await generateChatbotReply({
      userId: 'r-guided-1',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'Start guided form filling.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          timezone: 'Asia/Kolkata',
          draftSession: multiMsg.draftSession,
          clientAction: 'AUTO_INIT_FORM',
        },
      },
    });
    assert.equal(resumed.draftSession.collectedValues.itemName, 'Biryani');
    assert.deepEqual(resumed.missingFields, ['pickupAddress']);
    assert.equal(resumed.populateConfirmed, true);
    assert.ok(resumed.fieldUpdates.some((u) => u.field === 'preparedAt' && u.value === '2026-12-16T06:00'));

    // 10. Completing final missing field fills form for user review WITHOUT auto-submitting
    const completed = await generateChatbotReply({
      userId: 'r-guided-1',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'Near the main entrance, Building A, Vijayawada.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          timezone: 'Asia/Kolkata',
          draftSession: resumed.draftSession,
        },
      },
    });
    assert.equal(completed.action, 'FILL_FORM');
    assert.equal(completed.populateConfirmed, true);
    assert.equal(completed.draftSession.status, 'FORM_READY');
    assert.ok(completed.fieldUpdates.some((u) => u.field === 'pickupAddress'));
    assert.match(completed.message, /review.*submit/i);
  });

  test('GUIDED FORM FILLING CORRECTIONS: Pending-question context, KEEP_EXISTING_VALUE, pickupAddress extraction, SUBMISSION_REQUEST & FORM_READY', async () => {
    const fixedNow = new Date('2026-12-16T09:33:00.000Z'); // 15:03 IST
    const restId = new Types.ObjectId().toString();

    const callGuided = (
      message: string,
      draftSession: any,
      formValues: Record<string, unknown> = {}
    ) =>
      generateChatbotReply({
        userId: restId,
        role: 'RESTAURANT_REPRESENTATIVE',
        now: fixedNow,
        input: {
          message,
          history: [],
          context: {
            currentRoute: '/restaurant/offers/new',
            activeFormId: 'restaurant_food_offer',
            timezone: 'Asia/Kolkata',
            formValues,
            draftSession,
          },
        },
      });

    // 1. "Yes, today at 7 AM it was prepared." when pendingField = 'preparedAt'
    const draftAwaitingPrep = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      pendingField: 'preparedAt',
      missingFields: ['preparedAt', 'availableUntil', 'pickupAddress'],
      collectedValues: {
        itemName: 'Biryani',
        quantity: 10,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
      },
    };
    const prepReply = await callGuided(
      'Yes, today at 7:00 AM it was prepared.',
      draftAwaitingPrep
    );
    assert.equal(prepReply.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');
    assert.equal(prepReply.populateConfirmed, true);
    assert.ok(
      prepReply.fieldUpdates.some(
        (u) => u.field === 'preparedAt' && u.value === '2026-12-16T07:00'
      )
    );
    assert.equal(prepReply.draftSession.pendingField, 'availableUntil');
    assert.match(prepReply.message, /until when/i);

    // 8. Unrelated message while form is open (COLLECTING, awaiting availableUntil / pickupAddress) must NOT corrupt any field
    const draftAwaitingAddress = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      pendingField: 'pickupAddress',
      missingFields: ['pickupAddress'],
      collectedValues: {
        itemName: 'Biryani',
        quantity: 10,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
        preparedAt: '2026-12-16T07:00',
        availableUntil: '2026-12-16T18:00',
      },
    };
    const unrelatedRes = await callGuided(
      'The traffic outside is very busy this afternoon.',
      draftAwaitingAddress
    );
    assert.equal(unrelatedRes.action, 'ASK_CLARIFICATION');
    assert.equal(unrelatedRes.fieldUpdates.length, 0);
    assert.equal(unrelatedRes.draftSession.collectedValues.pickupAddress, undefined);
    assert.equal(unrelatedRes.draftSession.pendingField, 'pickupAddress');

    // 10 & 11. Attempt to submit / publish while missing pickupAddress -> never modifies pickupAddress, keeps COLLECTING
    const incompleteSubmit = await callGuided(
      'Ahead and published the food order.',
      draftAwaitingAddress
    );
    assert.equal(incompleteSubmit.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(incompleteSubmit.fieldUpdates.length, 0);
    assert.equal(incompleteSubmit.draftSession.collectedValues.pickupAddress, undefined);
    assert.equal(incompleteSubmit.draftSession.status, 'COLLECTING');
    assert.match(incompleteSubmit.message, /missing.*pickup address/i);

    const incompleteSubmit2 = await callGuided(
      'Publish the food order.',
      draftAwaitingAddress
    );
    assert.equal(incompleteSubmit2.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(incompleteSubmit2.fieldUpdates.length, 0);
    assert.equal(incompleteSubmit2.draftSession.collectedValues.pickupAddress, undefined);

    // 2, 3 & 12. KEEP_EXISTING_VALUE on pickupAddress:
    // First, when empty -> explains no existing value yet and NEVER stores instruction sentence as pickupAddress
    const keepWhenEmpty = await callGuided(
      'Keep the pickup address as it is.',
      draftAwaitingAddress
    );
    assert.equal(keepWhenEmpty.intentCategory, 'KEEP_EXISTING_VALUE');
    assert.equal(keepWhenEmpty.action, 'ASK_CLARIFICATION');
    assert.equal(keepWhenEmpty.fieldUpdates.length, 0);
    assert.equal(keepWhenEmpty.draftSession.collectedValues.pickupAddress, undefined);

    // When form has valid pre-filled pickupAddress -> preserves it without generating a fieldUpdate, marks FORM_READY
    const prefilledFormValues = {
      pickupAddress: '12 MG Road, Vijayawada',
    };
    const keepPrefilled = await callGuided(
      'For pickup address keep it as it is, no need of modification.',
      draftAwaitingAddress,
      prefilledFormValues
    );
    assert.equal(keepPrefilled.intentCategory, 'KEEP_EXISTING_VALUE');
    assert.equal(keepPrefilled.fieldUpdates.length, 0);
    assert.equal(
      keepPrefilled.draftSession.collectedValues.pickupAddress,
      '12 MG Road, Vijayawada'
    );
    assert.equal(keepPrefilled.draftSession.status, 'FORM_READY');
    assert.equal(keepPrefilled.action, 'FORM_READY');

    // 3b & 12b. "Leave the existing address unchanged." also preserves existing address & NEVER stores phrase
    const leaveUnchanged = await callGuided(
      'Leave the existing address unchanged.',
      keepPrefilled.draftSession,
      prefilledFormValues
    );
    assert.equal(leaveUnchanged.intentCategory, 'KEEP_EXISTING_VALUE');
    assert.equal(leaveUnchanged.fieldUpdates.length, 0);
    assert.equal(
      leaveUnchanged.draftSession.collectedValues.pickupAddress,
      '12 MG Road, Vijayawada'
    );
    assert.equal(leaveUnchanged.draftSession.status, 'FORM_READY');

    // 4. "Change the pickup address to besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam."
    const addrUpdate = await callGuided(
      'Change the pickup address to besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam.',
      leaveUnchanged.draftSession
    );
    assert.equal(addrUpdate.intentCategory, 'UPDATE_FORM');
    assert.equal(addrUpdate.action, 'UPDATE_FIELD');
    assert.equal(addrUpdate.populateConfirmed, true);
    assert.equal(
      addrUpdate.draftSession.collectedValues.pickupAddress,
      'besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam'
    );
    assert.ok(
      addrUpdate.fieldUpdates.some(
        (u) =>
          u.field === 'pickupAddress' &&
          u.value ===
            'besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam'
      )
    );
    assert.equal(addrUpdate.draftSession.status, 'FORM_READY');

    // 5, 6 & 11. Submission requests on FORM_READY ("Publish the food order." & "Go ahead and submit it.")
    const publishReady = await callGuided(
      'Publish the food order.',
      addrUpdate.draftSession
    );
    assert.equal(publishReady.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(publishReady.action, 'FORM_READY');
    assert.equal(publishReady.fieldUpdates.length, 0);
    assert.equal(
      publishReady.draftSession.collectedValues.pickupAddress,
      'besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam'
    );
    assert.match(publishReady.message, /verify the details and submit.*Submit button/i);

    const submitIt = await callGuided(
      'Go ahead and submit it.',
      publishReady.draftSession
    );
    assert.equal(submitIt.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(submitIt.action, 'FORM_READY');
    assert.equal(submitIt.fieldUpdates.length, 0);
    assert.equal(
      submitIt.draftSession.collectedValues.pickupAddress,
      'besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam'
    );

    // 7. "What happens after I submit?" -> guidance answer, draft preserved intact
    const afterSubmitQ = await callGuided(
      'What happens after I submit?',
      submitIt.draftSession
    );
    assert.equal(afterSubmitQ.intentCategory, 'FORM_SUBMISSION_GUIDANCE');
    assert.equal(afterSubmitQ.action, 'ANSWER');
    assert.equal(afterSubmitQ.fieldUpdates.length, 0);
    assert.equal(afterSubmitQ.draftSession.status, 'FORM_READY');
    assert.equal(
      afterSubmitQ.draftSession.collectedValues.pickupAddress,
      'besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam'
    );

    // 9. Modification request after FORM_READY (valid -> preserves address & keeps FORM_READY; invalid -> returns COLLECTING)
    const editQtyAfterReady = await callGuided(
      'Change quantity to 15 kg.',
      submitIt.draftSession
    );
    assert.equal(editQtyAfterReady.intentCategory, 'UPDATE_FORM');
    assert.equal(editQtyAfterReady.draftSession.collectedValues.quantity, 15);
    assert.equal(
      editQtyAfterReady.draftSession.collectedValues.pickupAddress,
      'besides many Minds preschool Sujatha Nagar Pendurthi Visakhapatnam'
    );
    assert.equal(editQtyAfterReady.draftSession.status, 'FORM_READY');

    const invalidAfterReady = await callGuided(
      'Change quantity to -5 kg.',
      editQtyAfterReady.draftSession
    );
    assert.equal(invalidAfterReady.action, 'ASK_CLARIFICATION');
    assert.equal(invalidAfterReady.draftSession.status, 'COLLECTING');
    assert.ok(invalidAfterReady.rejectedFields.length > 0);
  });

  test('MULTILINGUAL REPAIR (EN / TE / HI): Navigation execution, language switching, Biryani guided forms, indic dates & TTS WAV/error validation', async () => {
    mockAllLlmsDown();
    const fixedNow = new Date('2026-12-16T09:33:00.000Z'); // 15:03 IST
    const restId = new Types.ObjectId();
    mockAuthUser(restId, 'RESTAURANT_REPRESENTATIVE');
    const restToken = makeToken(restId, 'RESTAURANT_REPRESENTATIVE');

    // A. Navigation across English, Telugu & Hindi -> exact NAVIGATE + route + matching response language
    const navMatrix: Array<[string, 'en' | 'te' | 'hi', string]> = [
      ['Go to donation form.', 'en', '/restaurant/offers/new'],
      ['డొనేషన్ ఫామ్ కి వెళ్ళు', 'te', '/restaurant/offers/new'],
      ['दान फॉर्म पर जाओ', 'hi', '/restaurant/offers/new'],
      ['Open my history.', 'en', '/restaurant/history'],
      ['నా హిస్టరీ పేజ్ కి వెళ్ళు', 'te', '/restaurant/history'],
      ['मेरी हिस्ट्री खोलो', 'hi', '/restaurant/history'],
      ['Show my profile.', 'en', '/restaurant/profile'],
      ['నా ప్రొఫైల్ చూపించు', 'te', '/restaurant/profile'],
      ['मेरी प्रोफाइल दिखाओ', 'hi', '/restaurant/profile'],
    ];

    for (const [message, expectedLang, expectedRoute] of navMatrix) {
      const res = await postChatbot({ message, history: [] }, restToken);
      assert.equal(res.status, 200, `Expected 200 for "${message}"`);
      const data = res.body.data as any;
      assert.equal(data.language, expectedLang, `Expected lang=${expectedLang} for "${message}"`);
      assert.equal(data.action, 'NAVIGATE', `Expected action=NAVIGATE for "${message}"`);
      assert.equal(data.route, expectedRoute, `Expected route=${expectedRoute} for "${message}"`);
      assert.equal(data.provider, 'deterministic');
    }

    // D. Language preservation & natural switching: TE -> TE -> EN -> HI -> EN
    const sw1 = await postChatbot(
      {
        message: 'నా దగ్గర 10 కేజీల బిర్యానీ ఉంది నేనేం చేయగలను',
        history: [],
        context: { preferredLanguage: 'en' },
      },
      restToken
    );
    assert.equal(sw1.status, 200);
    const sw1Data = sw1.body.data as any;
    assert.equal(sw1Data.language, 'te');
    assert.equal(sw1Data.intentCategory, 'DONATION_GUIDANCE');
    assert.equal(sw1Data.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(sw1Data.draftSession.collectedValues.quantity, 10);
    assert.equal(sw1Data.draftSession.collectedValues.unit, 'Kg');
    assert.equal(sw1Data.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');

    const sw2 = await postChatbot(
      {
        message: 'డొనేషన్ ఫామ్ కి వెళ్ళు',
        history: [{ role: 'assistant', content: sw1Data.message }],
        context: { preferredLanguage: 'te', draftSession: sw1Data.draftSession },
      },
      restToken
    );
    assert.equal((sw2.body.data as any).language, 'te');
    assert.equal((sw2.body.data as any).action, 'NAVIGATE');
    assert.equal((sw2.body.data as any).route, '/restaurant/offers/new');

    const sw3 = await postChatbot(
      {
        message: 'Show my profile.',
        history: [],
        context: { preferredLanguage: 'te', draftSession: sw1Data.draftSession },
      },
      restToken
    );
    assert.equal((sw3.body.data as any).language, 'en');
    assert.equal((sw3.body.data as any).action, 'NAVIGATE');
    assert.equal((sw3.body.data as any).route, '/restaurant/profile');

    const sw4 = await postChatbot(
      {
        message: 'मेरी हिस्ट्री खोलो',
        history: [],
        context: { preferredLanguage: 'en' },
      },
      restToken
    );
    assert.equal((sw4.body.data as any).language, 'hi');
    assert.equal((sw4.body.data as any).route, '/restaurant/history');

    // B. Food donation intent in EN / TE / HI -> English-normalized values + same-language prompt
    for (const [msg, lang] of [
      ['I want to donate 10 kg Biryani.', 'en'],
      ['నా దగ్గర 10 కేజీల బిర్యానీ ఉంది. దానం చేయాలనుకుంటున్నాను.', 'te'],
      ['मेरे पास 10 किलो बिरयानी है। मैं इसे दान करना चाहता हूँ।', 'hi'],
    ] as const) {
      const res = await generateChatbotReply({
        userId: restId.toString(),
        role: 'RESTAURANT_REPRESENTATIVE',
        now: fixedNow,
        input: { message: msg, history: [], context: { timezone: 'Asia/Kolkata' } },
      });
      assert.equal(res.language, lang);
      assert.equal(res.intentCategory, 'CREATE_DONATION');
      assert.equal(res.route, '/restaurant/offers/new');
      assert.equal(res.draftSession.collectedValues.itemName, 'Biryani');
      assert.equal(res.draftSession.collectedValues.quantity, 10);
      assert.equal(res.draftSession.collectedValues.unit, 'Kg');
      assert.equal(res.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');
    }

    // C. Telugu full guided form collection flow (English-normalized fields, Telugu replies)
    const teInit = await generateChatbotReply({
      userId: 'te-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'Start guided form filling.',
        language: 'te',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'te',
          timezone: 'Asia/Kolkata',
          clientAction: 'AUTO_INIT_FORM',
        },
      },
    });
    assert.equal(teInit.language, 'te');
    assert.match(teInit.message, /ఆహారాన్ని/);

    const teItem = await generateChatbotReply({
      userId: 'te-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'బిర్యానీ.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'te',
          timezone: 'Asia/Kolkata',
          draftSession: teInit.draftSession,
        },
      },
    });
    assert.equal(teItem.language, 'te');
    assert.equal(teItem.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(teItem.draftSession.collectedValues.foodCategory, 'COOKED_MEALS');
    assert.match(teItem.message, /పరిమాణంలో/);

    const teQty = await generateChatbotReply({
      userId: 'te-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: '10 కేజీలు.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'te',
          timezone: 'Asia/Kolkata',
          draftSession: teItem.draftSession,
        },
      },
    });
    assert.equal(teQty.language, 'te');
    assert.equal(teQty.draftSession.collectedValues.quantity, 10);
    assert.equal(teQty.draftSession.collectedValues.unit, 'Kg');
    assert.match(teQty.message, /తయారు/);

    const tePrep = await generateChatbotReply({
      userId: 'te-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'ఈరోజు ఉదయం 7 గంటలకు.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'te',
          timezone: 'Asia/Kolkata',
          draftSession: teQty.draftSession,
        },
      },
    });
    assert.equal(tePrep.language, 'te');
    assert.equal(tePrep.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');
    assert.match(tePrep.message, /అందుబాటులో/);

    const teAvail = await generateChatbotReply({
      userId: 'te-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'ఈరోజు సాయంత్రం 6 గంటల వరకు.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'te',
          timezone: 'Asia/Kolkata',
          draftSession: tePrep.draftSession,
        },
      },
    });
    assert.equal(teAvail.language, 'te');
    assert.equal(teAvail.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');
    assert.equal(teAvail.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(teAvail.draftSession.collectedValues.quantity, 10);

    // C2. Hindi guided form + date/time + field modification preservation
    const hiMulti = await generateChatbotReply({
      userId: 'hi-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'मेरे पास 10 किलो बिरयानी है, आज सुबह 7 बजे तैयार किया गया और आज शाम 6 बजे तक उपलब्ध है।',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'hi',
          timezone: 'Asia/Kolkata',
          draftSession: {
            formId: 'restaurant_food_offer',
            mode: 'GUIDED',
            status: 'COLLECTING',
            collectedValues: {},
          },
        },
      },
    });
    assert.equal(hiMulti.language, 'hi');
    assert.equal(hiMulti.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(hiMulti.draftSession.collectedValues.quantity, 10);
    assert.equal(hiMulti.draftSession.collectedValues.unit, 'Kg');
    assert.equal(hiMulti.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');
    assert.equal(hiMulti.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');
    assert.match(hiMulti.message, /पता/);

    const hiMod = await generateChatbotReply({
      userId: 'hi-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'मात्रा बदलकर 15 किलो कर दो।',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'hi',
          timezone: 'Asia/Kolkata',
          draftSession: hiMulti.draftSession,
        },
      },
    });
    assert.equal(hiMod.language, 'hi');
    assert.equal(hiMod.intentCategory, 'UPDATE_FORM');
    assert.equal(hiMod.draftSession.collectedValues.quantity, 15);
    assert.equal(hiMod.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(hiMod.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');

    const teMod = await generateChatbotReply({
      userId: 'te-guided',
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'పరిమాణం 15 కేజీలకు మార్చండి.',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          preferredLanguage: 'te',
          timezone: 'Asia/Kolkata',
          draftSession: teAvail.draftSession,
        },
      },
    });
    assert.equal(teMod.language, 'te');
    assert.equal(teMod.intentCategory, 'UPDATE_FORM');
    assert.equal(teMod.draftSession.collectedValues.quantity, 15);
    assert.equal(teMod.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(teMod.draftSession.collectedValues.preparedAt, '2026-12-16T07:00');

    // E. TTS pipeline (EN / TE / HI WAV validation, voice=charvi check, & invalid non-WAV handling)
    const makeMinimalWav = () => {
      const buf = Buffer.alloc(48);
      buf.write('RIFF', 0, 'ascii');
      buf.writeUInt32LE(40, 4);
      buf.write('WAVE', 8, 'ascii');
      buf.write('fmt ', 12, 'ascii');
      buf.writeUInt32LE(16, 16);
      buf.writeUInt16LE(1, 20);
      buf.writeUInt16LE(1, 22);
      buf.writeUInt32LE(24000, 24);
      buf.writeUInt32LE(48000, 28);
      buf.writeUInt16LE(2, 32);
      buf.writeUInt16LE(16, 34);
      buf.write('data', 36, 'ascii');
      buf.writeUInt32LE(4, 40);
      return buf;
    };

    const capturedTtsPayloads: Array<{ text: string; language: string; voice: string }> = [];
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      if (init?.body) {
        capturedTtsPayloads.push(JSON.parse(String(init.body)));
      }
      return new Response(makeMinimalWav(), {
        status: 200,
        headers: { 'Content-Type': 'audio/wav' },
      });
    }) as typeof fetch;

    for (const [lang, text] of [
      ['en', 'Taking you to your donation history.'],
      ['te', 'సరే, నేను మిమ్మల్ని మీ విరాళాల చరిత్ర పేజీకి తీసుకెళ్తున్నాను.'],
      ['hi', 'ठीक है, मैं आपको दान इतिहास पर ले जा रहा हूँ।'],
    ] as const) {
      const ttsRes = await postTts({ text, language: lang }, restToken);
      assert.equal(ttsRes.status, 200);
      assert.match(ttsRes.contentType ?? '', /audio\/wav/i);
      assert.equal(Buffer.from(ttsRes.bytes).subarray(0, 4).toString('ascii'), 'RIFF');
      assert.equal(Buffer.from(ttsRes.bytes).subarray(8, 12).toString('ascii'), 'WAVE');
    }
    assert.deepEqual(
      capturedTtsPayloads.map((p) => [p.language, p.voice]),
      [
        ['en', 'charvi'],
        ['te', 'charvi'],
        ['hi', 'charvi'],
      ]
    );

    // Invalid / corrupt non-WAV payload from Mithi returns 502 cleanly (never passes corrupt blob through)
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'broken' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const badWavRes = await postTts({ text: 'Hello', language: 'te' }, restToken);
    assert.equal(badWavRes.status, 502);
  });

  test('VOICE & MULTILINGUAL NUMBER / CORRECTION / KEEP / ADDRESS / RELIABILITY REPAIR', async () => {
    mockAllLlmsDown();
    const fixedNow = new Date('2026-12-16T09:33:00.000Z'); // 15:03 IST
    const restId = new Types.ObjectId().toString();

    const callVoice = (
      message: string,
      draftSession: any,
      extraContext: Record<string, unknown> = {},
      userIdOverride: string = restId
    ) =>
      generateChatbotReply({
        userId: userIdOverride,
        role: 'RESTAURANT_REPRESENTATIVE',
        now: fixedNow,
        input: {
          message,
          history: [],
          context: {
            currentRoute: '/restaurant/offers/new',
            activeFormId: 'restaurant_food_offer',
            timezone: 'Asia/Kolkata',
            draftSession,
            ...extraContext,
          },
        },
      });

    // A. Number-word extraction (Telugu & Hindi cardinals + half-fractions)
    const fiveBiryani = await generateChatbotReply({
      userId: restId,
      role: 'RESTAURANT_REPRESENTATIVE',
      now: fixedNow,
      input: {
        message: 'ఐదు కేజీల బిర్యానీని దానం చేయాలనుకుంటున్నాను',
        history: [],
        context: { timezone: 'Asia/Kolkata' },
      },
    });
    assert.equal(fiveBiryani.language, 'te');
    assert.equal(fiveBiryani.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(fiveBiryani.draftSession.collectedValues.quantity, 5);
    assert.equal(fiveBiryani.draftSession.collectedValues.unit, 'Kg');

    const numCases: Array<[string, 'te' | 'hi', number]> = [
      ['ఐదు కేజీలు', 'te', 5],
      ['పది కేజీలు', 'te', 10],
      ['పదిహేను కేజీలు', 'te', 15],
      ['ఇరవై కేజీలు', 'te', 20],
      ['రెండున్నర కేజీలు', 'te', 2.5],
      ['पांच किलो', 'hi', 5],
      ['दस किलो', 'hi', 10],
      ['पंद्रह किलो', 'hi', 15],
      ['बीस किलो', 'hi', 20],
      ['ढाई किलो', 'hi', 2.5],
    ];
    for (const [phrase, expectedLang, expectedQty] of numCases) {
      const res = await callVoice(phrase, {
        formId: 'restaurant_food_offer',
        mode: 'GUIDED',
        status: 'COLLECTING',
        pendingField: 'quantity',
        missingFields: ['quantity', 'availableUntil', 'pickupAddress'],
        collectedValues: {
          itemName: 'Biryani',
          foodCategory: 'COOKED_MEALS',
        },
      });
      assert.equal(res.language, expectedLang, `Lang mismatch for "${phrase}"`);
      assert.equal(
        res.draftSession.collectedValues.quantity,
        expectedQty,
        `Quantity mismatch for "${phrase}"`
      );
      assert.equal(res.draftSession.collectedValues.unit, 'Kg');
    }

    // B. Correction & Replacement Intent (7 AM -> 8 AM across EN / TE / HI + negative quantity contrast 5 Kg -> 10 Kg)
    const draftWithPrep7Am = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      lastConfirmedField: 'preparedAt',
      pendingField: 'pickupAddress',
      missingFields: ['pickupAddress'],
      collectedValues: {
        itemName: 'Biryani',
        quantity: 5,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
        preparedAt: '2026-12-16T07:00',
        availableUntil: '2026-12-16T18:00',
      },
    };

    for (const [corrMsg, expectedLang] of [
      ['మర్చిపోయాను ఇవాళ మార్నింగ్ ఎనిమిది గంటలకు మేము తయారు చేసాము', 'te'],
      ['నిజానికి ఎనిమిది గంటలకు తయారు చేశాము.', 'te'],
      ['కాదు, ఎనిమిది గంటలకు.', 'te'],
      ['मैं भूल गया, इसे सुबह 8 बजे कर दो।', 'hi'],
      ['असल में यह सुबह 8 बजे तैयार हुआ था।', 'hi'],
      ['Actually, it was 8 AM.', 'en'],
      ['I forgot; change it to 8 AM.', 'en'],
      ['No, the correct time is 8 AM.', 'en'],
    ] as const) {
      const corrRes = await callVoice(corrMsg, draftWithPrep7Am);
      assert.equal(corrRes.language, expectedLang);
      assert.equal(corrRes.intentCategory, 'UPDATE_FORM');
      assert.equal(
        corrRes.draftSession.collectedValues.preparedAt,
        '2026-12-16T08:00',
        `Expected 08:00 for "${corrMsg}", got ${corrRes.draftSession.collectedValues.preparedAt}`
      );
      assert.equal(corrRes.draftSession.collectedValues.availableUntil, '2026-12-16T18:00');
      assert.equal(corrRes.draftSession.collectedValues.itemName, 'Biryani');
    }

    // Negative contrast quantity correction: "ఐదు కేజీల బిర్యానీ కాదు పది కేజీల బిర్యానీ" -> 10 Kg ONLY!
    const contrastQty = await callVoice(
      'నేను మర్చిపోయాను అది ఐదు కేజీల బిర్యానీ కాదు పది కేజీల బిర్యానీ',
      draftWithPrep7Am
    );
    assert.equal(contrastQty.intentCategory, 'UPDATE_FORM');
    assert.equal(contrastQty.draftSession.collectedValues.quantity, 10);
    assert.equal(contrastQty.draftSession.collectedValues.unit, 'Kg');
    assert.equal(contrastQty.draftSession.collectedValues.itemName, 'Biryani');
    assert.ok(
      contrastQty.fieldUpdates.some((u) => u.field === 'quantity' && u.value === 10)
    );
    assert.ok(
      !contrastQty.fieldUpdates.some((u) => u.field === 'quantity' && u.value === 5)
    );

    // C. KEEP_EXISTING_VALUE in Telugu, Hindi & English
    const formValuesWithAddr = { pickupAddress: '12 MG Road, Vijayawada' };
    for (const [keepPhrase, lang] of [
      ['పికప్ అడ్రస్ ని అలాగే ఉంచే దాన్ని ఏమి మార్చుకో', 'te'],
      ['అలాగే ఉంచు.', 'te'],
      ['इसे ऐसे ही रहने दो।', 'hi'],
      ['Keep it as it is.', 'en'],
    ] as const) {
      const keepRes = await callVoice(
        keepPhrase,
        {
          ...contrastQty.draftSession,
          pendingField: 'pickupAddress',
          missingFields: ['pickupAddress'],
        },
        { formValues: formValuesWithAddr }
      );
      assert.equal(keepRes.language, lang);
      assert.equal(keepRes.intentCategory, 'KEEP_EXISTING_VALUE');
      assert.equal(keepRes.fieldUpdates.length, 0);
      assert.equal(
        keepRes.draftSession.collectedValues.pickupAddress,
        '12 MG Road, Vijayawada'
      );
      assert.equal(keepRes.draftSession.status, 'FORM_READY');
    }

    // D. Explicit Telugu & Hindi suffix address modifications & uncertain ASR transcription blocking
    const restIdAddr = new Types.ObjectId().toString();
    const teClearAddr = await callVoice(
      'సుజాతనగర్ పెందుర్తి విశాఖపట్నం కి మార్చు',
      contrastQty.draftSession,
      {},
      restIdAddr
    );
    assert.equal(teClearAddr.intentCategory, 'UPDATE_FORM');
    assert.equal(
      teClearAddr.draftSession.collectedValues.pickupAddress,
      'సుజాతనగర్ పెందుర్తి విశాఖపట్నం'
    );
    assert.ok(
      teClearAddr.fieldUpdates.some(
        (u) =>
          u.field === 'pickupAddress' && u.value === 'సుజాతనగర్ పెందుర్తి విశాఖపట్నం'
      )
    );

    const hiClearAddr = await callVoice(
      'गांधी नगर, विजयवाड़ा कर दो।',
      teClearAddr.draftSession,
      {},
      restIdAddr
    );
    assert.equal(hiClearAddr.intentCategory, 'UPDATE_FORM');
    assert.equal(
      hiClearAddr.draftSession.collectedValues.pickupAddress,
      'गांधी नगर, विजयवाड़ा'
    );

    // Ambiguous / garbled ASR transcription ("బిగ్ సైజ్ మినీ మై స్కూల్...") -> flags uncertainFields, blocks premature confirmation!
    const asrUncertain = await callVoice(
      'బిగ్ సైజ్ మినీ మై స్కూల్ సుజాతనగర్ పెందుర్తి విశాఖపట్నం కి మార్చు',
      contrastQty.draftSession,
      { speechConfidence: 0.45 },
      restIdAddr
    );
    assert.equal(asrUncertain.action, 'ASK_CLARIFICATION');
    assert.equal(asrUncertain.fieldUpdates.length, 0);
    assert.equal(asrUncertain.draftSession.collectedValues.pickupAddress, undefined);
    assert.deepEqual(asrUncertain.draftSession.uncertainFields, ['pickupAddress']);
    assert.equal(
      asrUncertain.draftSession.uncertainValues?.pickupAddress,
      'బిగ్ సైజ్ మినీ మై స్కూల్ సుజాతనగర్ పెందుర్తి విశాఖపట్నం'
    );

    // E. General CONFIRM_FILL button cannot populate/approve an uncertain/incomplete draft
    const blockedConfirm = await callVoice(
      'Yes, fill the form.',
      asrUncertain.draftSession,
      {
        clientAction: 'CONFIRM_FILL',
      },
      restIdAddr
    );
    assert.equal(blockedConfirm.action, 'ASK_CLARIFICATION');
    assert.equal(blockedConfirm.populateConfirmed, false);
    assert.equal(blockedConfirm.fieldUpdates.length, 0);

    // E2. Idempotent retry via clientRequestId preserves draft without duplicating/mutating state,
    // and failed LLM requests do not corrupt confirmed draft values.
    const reqKey = 'req-retry-idempotent-1';
    const firstCall = await callVoice(
      'Change quantity to 15 kg.',
      teClearAddr.draftSession,
      { clientRequestId: reqKey },
      restIdAddr
    );
    const dupRetryCall = await callVoice(
      'Change quantity to 15 kg.',
      teClearAddr.draftSession,
      { clientRequestId: reqKey },
      restIdAddr
    );
    assert.equal(dupRetryCall.draftSession.collectedValues.quantity, 15);
    assert.deepEqual(dupRetryCall.fieldUpdates, firstCall.fieldUpdates);
    assert.equal(dupRetryCall.message, firstCall.message);

    // Failed LLM request during active draft throws 503 cleanly without mutating the caller's draft
    await assert.rejects(
      () =>
        callVoice(
          'Why does HRIDAYA verify institutions?',
          firstCall.draftSession,
          {
            clientRequestId: 'req-fail-will-not-cache',
          },
          restIdAddr
        ),
      /unavailable|trouble/i
    );
    assert.equal(firstCall.draftSession.collectedValues.quantity, 15);
    assert.equal(
      firstCall.draftSession.collectedValues.pickupAddress,
      'సుజాతనగర్ పెందుర్తి విశాఖపట్నం'
    );
  });

  test('LOCALIZED VALIDATION ERRORS (EN / TE / HI), KEEP-EXISTING-ADDRESS & FORM_READY CONDITIONS', async () => {
    mockAllLlmsDown();
    // 19:25 IST so 7:00 PM today is in the past
    const eveningNow = new Date('2026-12-16T13:55:00.000Z');
    const restId = new Types.ObjectId().toString();

    const baseDraft = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      pendingField: 'availableUntil',
      missingFields: ['availableUntil', 'pickupAddress'],
      collectedValues: {
        itemName: 'Biryani',
        quantity: 5,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
        preparedAt: '2026-12-16T07:00',
      },
    };

    const callEvening = (
      message: string,
      draftSession: any,
      extraContext: Record<string, unknown> = {}
    ) =>
      generateChatbotReply({
        userId: restId,
        role: 'RESTAURANT_REPRESENTATIVE',
        now: eveningNow,
        input: {
          message,
          history: [],
          context: {
            currentRoute: '/restaurant/offers/new',
            activeFormId: 'restaurant_food_offer',
            timezone: 'Asia/Kolkata',
            draftSession,
            ...extraContext,
          },
        },
      });

    // 1. Telugu past-expiry validation error is returned in Telugu with internal fieldId intact
    const tePastErr = await callEvening(
      'బిర్యానీ సాయంత్రం 7 వరకు అందుబాటులో ఉంటుంది',
      baseDraft
    );
    assert.equal(tePastErr.language, 'te');
    assert.equal(tePastErr.action, 'ASK_CLARIFICATION');
    assert.equal(tePastErr.rejectedFields[0]?.field, 'availableUntil');
    assert.match(tePastErr.message, /గతించిపోయింది|భవిష్యత్తు/);
    assert.doesNotMatch(tePastErr.message, /must be in the future/i);

    // 2. Hindi validation errors (past expiry + invalid min quantity) are returned in Hindi
    const hiPastErr = await callEvening(
      'यह आज शाम 7 बजे तक उपलब्ध है।',
      baseDraft
    );
    assert.equal(hiPastErr.language, 'hi');
    assert.equal(hiPastErr.action, 'ASK_CLARIFICATION');
    assert.equal(hiPastErr.rejectedFields[0]?.field, 'availableUntil');
    assert.match(hiPastErr.message, /बीत चुका|भविष्य/);
    assert.doesNotMatch(hiPastErr.message, /must be in the future/i);

    const hiQtyErr = await callEvening('मात्रा बदलकर 0 कर दो।', baseDraft);
    assert.equal(hiQtyErr.language, 'hi');
    assert.equal(hiQtyErr.rejectedFields[0]?.field, 'quantity');
    assert.match(hiQtyErr.message, /कम से कम 1/);

    // 3. English past-expiry validation stays in English
    const enPastErr = await callEvening(
      'Available until today at 7 PM.',
      baseDraft
    );
    assert.equal(enPastErr.language, 'en');
    assert.equal(enPastErr.rejectedFields[0]?.field, 'availableUntil');
    assert.match(enPastErr.message, /must be in the future/i);

    // 4. Telugu keep-existing-address when pickupAddress is EMPTY -> blocked from FORM_READY, asks user cleanly
    const validWithAvail = {
      ...baseDraft,
      pendingField: 'pickupAddress',
      missingFields: ['pickupAddress'],
      collectedValues: {
        ...baseDraft.collectedValues,
        availableUntil: '2026-12-17T06:00',
      },
    };
    const teKeepEmpty = await callEvening(
      'పికప్ చిరునామా అలాగే ఉంచు ఎటువంటి మార్పు చేయవద్దు',
      validWithAvail,
      { formValues: { pickupAddress: '' } }
    );
    assert.equal(teKeepEmpty.language, 'te');
    assert.equal(teKeepEmpty.intentCategory, 'KEEP_EXISTING_VALUE');
    assert.equal(teKeepEmpty.action, 'ASK_CLARIFICATION');
    assert.equal(teKeepEmpty.draftSession.status, 'COLLECTING');
    assert.equal(teKeepEmpty.draftSession.collectedValues.pickupAddress, undefined);
    assert.ok(teKeepEmpty.missingFields.includes('pickupAddress'));
    assert.match(teKeepEmpty.message, /చిరునామా/);

    // 5. Telugu keep-existing-address when valid address exists -> preserves existing & reaches FORM_READY
    const teKeepValid = await callEvening(
      'పికప్ చిరునామా అలాగే ఉంచు ఎటువంటి మార్పు చేయవద్దు',
      validWithAvail,
      { formValues: { pickupAddress: '12 MG Road, Vijayawada' } }
    );
    assert.equal(teKeepValid.language, 'te');
    assert.equal(teKeepValid.intentCategory, 'KEEP_EXISTING_VALUE');
    assert.equal(teKeepValid.fieldUpdates.length, 0);
    assert.equal(teKeepValid.draftSession.status, 'FORM_READY');
    assert.equal(teKeepValid.action, 'FORM_READY');
    assert.equal(
      teKeepValid.draftSession.collectedValues.pickupAddress,
      '12 MG Road, Vijayawada'
    );
    assert.ok(
      teKeepValid.draftSummary.some(
        (s) => s.field === 'pickupAddress' && s.value === '12 MG Road, Vijayawada'
      )
    );

    // 6. FORM_READY blocked on SUBMISSION_REQUEST if a required manual field on the form was cleared
    const clearedOnForm = await callEvening(
      'Publish the food order.',
      teKeepValid.draftSession,
      {
        formValues: { pickupAddress: '' },
        manuallyEditedFields: ['pickupAddress'],
      }
    );
    assert.equal(clearedOnForm.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(clearedOnForm.draftSession.status, 'COLLECTING');
    assert.ok(clearedOnForm.missingFields.includes('pickupAddress'));
    assert.notEqual(clearedOnForm.action, 'FORM_READY');
  });

  test('FINAL TELUGU NIGHT-TIME PARSING (EN/TE/HI), MIDNIGHT ROLLOVER & SUBMISSION FLOW', async () => {
    mockAllLlmsDown();
    // Fixed clocks in Asia/Kolkata:
    // 15:03 IST (09:33 UTC), 21:00 IST (15:30 UTC), 22:00 IST (16:30 UTC), 2026-12-31 21:00 IST
    const afternoonIst = new Date('2026-12-16T09:33:00.000Z');
    const night9Ist = new Date('2026-12-16T15:30:00.000Z');
    const night10Ist = new Date('2026-12-16T16:30:00.000Z');
    const yearEnd9Ist = new Date('2026-12-31T15:30:00.000Z');
    const tz = 'Asia/Kolkata';

    // 1. Telugu day-period & night-time parsing (critical 9:30 PM fix)
    const te930 = extractDateTimeUpdates({
      message: 'ఈరోజు రాత్రి 9:30 వరకు ఉంటుంది.',
      now: afternoonIst,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(te930.availableUntil?.isoLocal, '2026-12-16T21:30');
    assert.equal(te930.availableUntilError, undefined);

    // Also valid when tested at 21:00 IST (future 21:30 IST); rejected when tested at 22:00 IST (past 21:30 IST)
    const te930At9Pm = extractDateTimeUpdates({
      message: 'ఈరోజు రాత్రి 9:30 వరకు ఉంటుంది.',
      now: night9Ist,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(te930At9Pm.availableUntil?.isoLocal, '2026-12-16T21:30');

    const te930Past = extractDateTimeUpdates({
      message: 'ఈరోజు రాత్రి 9:30 వరకు ఉంటుంది.',
      now: night10Ist,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(te930Past.availableUntil, undefined);
    assert.match(String(te930Past.availableUntilError), /గతించిపోయింది|భవిష్యత్తు/);

    const te9Pm = extractDateTimeUpdates({
      message: 'ఈరోజు రాత్రి 9 గంటల వరకు ఉంటుంది.',
      now: afternoonIst,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(te9Pm.availableUntil?.isoLocal, '2026-12-16T21:00');

    const te6Pm = extractDateTimeUpdates({
      message: 'ఈరోజు సాయంత్రం 6 గంటల వరకు ఉంటుంది.',
      now: afternoonIst,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(te6Pm.availableUntil?.isoLocal, '2026-12-16T18:00');

    const teTom6Am = extractDateTimeUpdates({
      message: 'రేపు ఉదయం 6 గంటల వరకు ఉంటుంది.',
      now: afternoonIst,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(teTom6Am.availableUntil?.isoLocal, '2026-12-17T06:00');

    const te11Pm = extractDateTimeUpdates({
      message: 'ఈరోజు రాత్రి 11 గంటలకు.',
      now: night9Ist,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(te11Pm.availableUntil?.isoLocal, '2026-12-16T23:00');

    // Midnight rollover: Dec 16 night 12 -> Dec 17 00:00, Dec 31 night 12 -> Jan 1 00:00
    const teMidnight = extractDateTimeUpdates({
      message: 'రాత్రి 12 గంటలకు.',
      now: night9Ist,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(teMidnight.availableUntil?.isoLocal, '2026-12-17T00:00');

    const teYearEndMidnight = extractDateTimeUpdates({
      message: 'ఈరోజు రాత్రి 12 గంటలకు.',
      now: yearEnd9Ist,
      timeZone: tz,
      awaitingField: 'availableUntil',
      language: 'te',
    });
    assert.equal(teYearEndMidnight.availableUntil?.isoLocal, '2027-01-01T00:00');

    // Day-period discrimination for preparedAt: morning 06:00, afternoon 14:00, 12 PM vs 12 AM, explicit 24h
    assert.equal(
      extractDateTimeUpdates({
        message: 'ఉదయం 6 గంటలకు తయారు చేశాము.',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'preparedAt',
      }).preparedAt?.isoLocal,
      '2026-12-16T06:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'మధ్యాహ్నం 2 గంటలకు తయారు చేశాము.',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'preparedAt',
      }).preparedAt?.isoLocal,
      '2026-12-16T14:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'Prepared today at 12:00 PM.',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'preparedAt',
      }).preparedAt?.isoLocal,
      '2026-12-16T12:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'Prepared today at 12:00 AM.',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'preparedAt',
      }).preparedAt?.isoLocal,
      '2026-12-16T00:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'Available until 21:30.',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'availableUntil',
      }).availableUntil?.isoLocal,
      '2026-12-16T21:30'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'Prepared at 09:30.',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'preparedAt',
      }).preparedAt?.isoLocal,
      '2026-12-16T09:30'
    );

    // 2. Timezone conversion accuracy (same instant in America/New_York = 2026-12-16 04:33 EST)
    const nyMidnight = extractDateTimeUpdates({
      message: 'Tonight at 12:00 AM.',
      now: afternoonIst,
      timeZone: 'America/New_York',
      awaitingField: 'availableUntil',
    });
    assert.equal(nyMidnight.availableUntil?.isoLocal, '2026-12-17T00:00');

    // 3. Equivalent Hindi & English time expressions
    assert.equal(
      extractDateTimeUpdates({
        message: 'आज रात 9:30 तक उपलब्ध है।',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'availableUntil',
        language: 'hi',
      }).availableUntil?.isoLocal,
      '2026-12-16T21:30'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'कल सुबह 6 बजे तक उपलब्ध रहेगा।',
        now: afternoonIst,
        timeZone: tz,
        awaitingField: 'availableUntil',
        language: 'hi',
      }).availableUntil?.isoLocal,
      '2026-12-17T06:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'आज रात 11 बजे तक।',
        now: night9Ist,
        timeZone: tz,
        awaitingField: 'availableUntil',
        language: 'hi',
      }).availableUntil?.isoLocal,
      '2026-12-16T23:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'रात 12 बजे।',
        now: night9Ist,
        timeZone: tz,
        awaitingField: 'availableUntil',
        language: 'hi',
      }).availableUntil?.isoLocal,
      '2026-12-17T00:00'
    );
    assert.equal(
      extractDateTimeUpdates({
        message: 'Available until tonight at 9:30.',
        now: night9Ist,
        timeZone: tz,
        awaitingField: 'availableUntil',
      }).availableUntil?.isoLocal,
      '2026-12-16T21:30'
    );

    // 4. End-to-end chatbot reply for "ఈరోజు రాత్రి 9:30 వరకు ఉంటుంది" -> 21:30 + submission flow (EN/TE/HI)
    const restId = new Types.ObjectId().toString();
    const callSub = (
      message: string,
      draftSession: any,
      extraCtx: Record<string, unknown> = {}
    ) =>
      generateChatbotReply({
        userId: restId,
        role: 'RESTAURANT_REPRESENTATIVE',
        now: afternoonIst,
        input: {
          message,
          history: [],
          context: {
            currentRoute: '/restaurant/offers/new',
            activeFormId: 'restaurant_food_offer',
            timezone: tz,
            draftSession,
            ...extraCtx,
          },
        },
      });

    const draftNeedAvail = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      pendingField: 'availableUntil',
      missingFields: ['availableUntil', 'pickupAddress'],
      collectedValues: {
        itemName: 'Biryani',
        quantity: 5,
        unit: 'Kg',
        foodCategory: 'COOKED_MEALS',
        preparedAt: '2026-12-16T08:00',
      },
    };
    const teAvailStep = await callSub(
      'ఈరోజు రాత్రి 9:30 వరకు ఉంటుంది',
      draftNeedAvail
    );
    assert.equal(teAvailStep.draftSession.collectedValues.availableUntil, '2026-12-16T21:30');
    assert.ok(
      teAvailStep.fieldUpdates.some(
        (u) => u.field === 'availableUntil' && u.value === '2026-12-16T21:30'
      )
    );

    // Incomplete draft + Telugu submission request -> must stay COLLECTING & ask missing pickupAddress
    const teSubmitMissing = await callSub(
      'అన్ని సరిగ్గా నే ఉన్నాయి సబ్మిట్ చేయు',
      teAvailStep.draftSession
    );
    assert.equal(teSubmitMissing.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(teSubmitMissing.draftSession.status, 'COLLECTING');
    assert.equal(teSubmitMissing.fieldUpdates.length, 0);
    assert.ok(teSubmitMissing.missingFields.includes('pickupAddress'));

    // Before form population (READY_FOR_CONFIRMATION, form not yet populated) -> populates first + directs manual Submit!
    const draftReadyUnpopulated = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'READY_FOR_CONFIRMATION' as const,
      pendingField: null,
      missingFields: [],
      collectedValues: {
        ...teAvailStep.draftSession.collectedValues,
        pickupAddress: '12 MG Road, Vijayawada',
      },
    };
    const teSubmitBeforePop = await callSub(
      'అన్ని సరిగ్గా నే ఉన్నాయి సబ్మిట్ చేయు',
      draftReadyUnpopulated,
      { formValues: {} }
    );
    assert.equal(teSubmitBeforePop.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(teSubmitBeforePop.action, 'FILL_FORM');
    assert.equal(teSubmitBeforePop.populateConfirmed, true);
    assert.ok(
      teSubmitBeforePop.fieldUpdates.some(
        (u) => u.field === 'availableUntil' && u.value === '2026-12-16T21:30'
      )
    );
    assert.equal(teSubmitBeforePop.draftSession.status, 'FORM_READY');
    assert.match(teSubmitBeforePop.message, /Submit/i);
    assert.doesNotMatch(teSubmitBeforePop.message, /ఫారమ్‌ను నింపాలా|would you like me to fill/i);

    // After form population (FORM_READY) -> does NOT ask to fill again or overwrite fields; tells user to click Submit manually!
    const teSubmitAfterPop = await callSub(
      'అన్ని సరిగ్గా నే ఉన్నాయి సబ్మిట్ చేయు',
      teSubmitBeforePop.draftSession,
      {
        formValues: {
          itemName: 'Biryani',
          quantity: 5,
          unit: 'Kg',
          foodCategory: 'COOKED_MEALS',
          preparedAt: '2026-12-16T08:00',
          availableUntil: '2026-12-16T21:30',
          pickupAddress: '12 MG Road, Vijayawada',
        },
      }
    );
    assert.equal(teSubmitAfterPop.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(teSubmitAfterPop.action, 'FORM_READY');
    assert.equal(teSubmitAfterPop.populateConfirmed, false);
    assert.equal(teSubmitAfterPop.fieldUpdates.length, 0);
    assert.match(teSubmitAfterPop.message, /Submit/i);
    assert.doesNotMatch(teSubmitAfterPop.message, /ఫారమ్‌ను నింపాలా|would you like me to fill|సమర్పించబడింది|submitted successfully/i);

    // Hindi & English submission requests on FORM_READY also recognize SUBMISSION_REQUEST without auto-submitting
    const hiSubmit = await callSub('सब सही है सबमिट कर दो।', teSubmitBeforePop.draftSession);
    assert.equal(hiSubmit.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(hiSubmit.action, 'FORM_READY');
    assert.equal(hiSubmit.fieldUpdates.length, 0);

    const enSubmit = await callSub(
      'Everything looks good, submit it.',
      teSubmitBeforePop.draftSession
    );
    assert.equal(enSubmit.intentCategory, 'SUBMISSION_REQUEST');
    assert.equal(enSubmit.action, 'FORM_READY');
    assert.equal(enSubmit.fieldUpdates.length, 0);
  });

  test('MULTILINGUAL NAVIGATION PIPELINE (EN/TE/HI), ALL 6 ROLES, NATURAL PHRASES & DRAFT PRESERVATION', async () => {
    mockAllLlmsDown();

    // 1. HTTP route guard: VERIFICATION_OFFICER and ADMIN receive 403 from /api/chatbot/message
    for (const restrictedRole of ['ADMIN', 'VERIFICATION_OFFICER'] as const) {
      const uid = new Types.ObjectId();
      mockAuthUser(uid, restrictedRole);
      const res = await postChatbot(
        { message: 'Go to my history page.', history: [] },
        makeToken(uid, restrictedRole)
      );
      assert.equal(res.status, 403, `Expected 403 for ${restrictedRole}`);
    }

    // 2. Concise & nukta/spacing EN/TE/HI navigation cases across allowed roles
    const matrix: Array<{
      role:
        | 'DONOR'
        | 'COMMUNITY_REPRESENTATIVE'
        | 'RESTAURANT_REPRESENTATIVE'
        | 'INSTITUTION_REPRESENTATIVE';
      cases: Array<{
        msg: string;
        lang: 'en' | 'te' | 'hi';
        action: 'NAVIGATE' | 'NONE';
        route: string | null;
      }>;
    }> = [
      {
        role: 'DONOR',
        cases: [
          { msg: 'Go to my history page.', lang: 'en', action: 'NAVIGATE', route: '/donor?tab=giving' },
          { msg: 'Go to history', lang: 'en', action: 'NAVIGATE', route: '/donor?tab=giving' },
          { msg: 'Open profile', lang: 'en', action: 'NAVIGATE', route: '/donor?tab=profile' },
          { msg: 'Where is my profile?', lang: 'en', action: 'NAVIGATE', route: '/donor?tab=profile' },
          { msg: 'Go to my dashboard.', lang: 'en', action: 'NAVIGATE', route: '/donor' },
          { msg: 'Take me to the new food offer page.', lang: 'en', action: 'NONE', route: null },
          { msg: 'నా హిస్టరీ పేజ్ కి వెళ్ళు.', lang: 'te', action: 'NAVIGATE', route: '/donor?tab=giving' },
          { msg: 'ప్రోఫైల్ ఓపెన్ చేయి', lang: 'te', action: 'NAVIGATE', route: '/donor?tab=profile' },
          { msg: 'డ్యాష్ బోర్డ్ కి వెళ్ళు', lang: 'te', action: 'NAVIGATE', route: '/donor' },
          { msg: 'కొత్త ఫుడ్ ఆఫర్ పేజీకి వెళ్ళు.', lang: 'te', action: 'NONE', route: null },
          { msg: 'मेरी हिस्ट्री पेज पर जाओ।', lang: 'hi', action: 'NAVIGATE', route: '/donor?tab=giving' },
          { msg: 'मेरी प्रोफाइल खोलो।', lang: 'hi', action: 'NAVIGATE', route: '/donor?tab=profile' },
          { msg: 'डैश बोर्ड पर जाओ', lang: 'hi', action: 'NAVIGATE', route: '/donor' },
          { msg: 'नया फ़ूड ऑफ़र पेज खोलो।', lang: 'hi', action: 'NONE', route: null },
        ],
      },
      {
        role: 'COMMUNITY_REPRESENTATIVE',
        cases: [
          { msg: 'Open community drives.', lang: 'en', action: 'NAVIGATE', route: '/donor?tab=community' },
          { msg: 'Open profile', lang: 'en', action: 'NAVIGATE', route: '/donor?tab=profile' },
          { msg: 'నా హిస్టరీ పేజ్ కి వెళ్ళు.', lang: 'te', action: 'NAVIGATE', route: '/donor?tab=giving' },
          { msg: 'मेरी हिस्ट्री पेज पर जाओ।', lang: 'hi', action: 'NAVIGATE', route: '/donor?tab=giving' },
          { msg: 'Open celebrate with purpose.', lang: 'en', action: 'NONE', route: null },
        ],
      },
      {
        role: 'RESTAURANT_REPRESENTATIVE',
        cases: [
          { msg: 'Go to history', lang: 'en', action: 'NAVIGATE', route: '/restaurant/history' },
          { msg: 'Open profile', lang: 'en', action: 'NAVIGATE', route: '/restaurant/profile' },
          { msg: 'Take me to the new food offer page.', lang: 'en', action: 'NAVIGATE', route: '/restaurant/offers/new' },
          { msg: 'Go to offers page', lang: 'en', action: 'NAVIGATE', route: '/restaurant/donations' },
          { msg: 'Go to my dashboard.', lang: 'en', action: 'NAVIGATE', route: '/restaurant' },
          { msg: 'ప్రోఫైల్ ఓపెన్ చేయి', lang: 'te', action: 'NAVIGATE', route: '/restaurant/profile' },
          { msg: 'కొత్త ఫుడ్ ఆఫర్ పేజీకి వెళ్ళు.', lang: 'te', action: 'NAVIGATE', route: '/restaurant/offers/new' },
          { msg: 'నా ఆఫర్లు చూపించు', lang: 'te', action: 'NAVIGATE', route: '/restaurant/donations' },
          { msg: 'डैश बोर्ड पर जाओ', lang: 'hi', action: 'NAVIGATE', route: '/restaurant' },
          { msg: 'नया फ़ूड ऑफ़र पेज खोलो।', lang: 'hi', action: 'NAVIGATE', route: '/restaurant/offers/new' },
          { msg: 'मेरी हिस्ट्री पेज पर जाओ।', lang: 'hi', action: 'NAVIGATE', route: '/restaurant/history' },
        ],
      },
      {
        role: 'INSTITUTION_REPRESENTATIVE',
        cases: [
          { msg: 'Go to my history page.', lang: 'en', action: 'NAVIGATE', route: '/institution/history' },
          { msg: 'Open profile', lang: 'en', action: 'NAVIGATE', route: '/institution/profile' },
          { msg: 'Go to offers page', lang: 'en', action: 'NAVIGATE', route: '/institution/offers' },
          { msg: 'Go to my dashboard.', lang: 'en', action: 'NAVIGATE', route: '/institution/dashboard' },
          { msg: 'Take me to the new food offer page.', lang: 'en', action: 'NONE', route: null },
          { msg: 'నా హిస్టరీ పేజ్ కి వెళ్ళు.', lang: 'te', action: 'NAVIGATE', route: '/institution/history' },
          { msg: 'మేరీ ప్రొఫైల్ ఓపెన్ చేయి', lang: 'te', action: 'NAVIGATE', route: '/institution/profile' },
          { msg: 'मेरी हिस्ट्री पेज पर जाओ।', lang: 'hi', action: 'NAVIGATE', route: '/institution/history' },
        ],
      },
    ];

    for (const group of matrix) {
      for (let i = 0; i < group.cases.length; i++) {
        const c = group.cases[i];
        const res = await generateChatbotReply({
          userId: `${group.role}-nav-${i}`,
          role: group.role,
          input: { message: c.msg, history: [] },
        });
        assert.equal(res.language, c.lang, `Lang mismatch for ${group.role} "${c.msg}"`);
        assert.equal(res.action, c.action, `Action mismatch for ${group.role} "${c.msg}"`);
        assert.equal(res.route, c.route, `Route mismatch for ${group.role} "${c.msg}"`);
        if (c.action === 'NONE') {
          assert.ok(res.message.length > 5);
        }
      }
    }

    // 3. Service-level unauthorized role checks (ADMIN / VERIFICATION_OFFICER) reject donor/restaurant/institution routes in user language
    for (const restrictedRole of ['ADMIN', 'VERIFICATION_OFFICER'] as const) {
      const teDenied = await generateChatbotReply({
        userId: `${restrictedRole}-te`,
        role: restrictedRole,
        input: { message: 'నా హిస్టరీ పేజ్ కి వెళ్ళు.', history: [] },
      });
      assert.equal(teDenied.language, 'te');
      assert.equal(teDenied.action, 'NONE');
      assert.equal(teDenied.route, null);
      assert.match(teDenied.message, /అనుమతి లేదు/);

      const hiDenied = await generateChatbotReply({
        userId: `${restrictedRole}-hi`,
        role: restrictedRole,
        input: { message: 'मेरी प्रोफाइल खोलो।', history: [] },
      });
      assert.equal(hiDenied.language, 'hi');
      assert.equal(hiDenied.action, 'NONE');
      assert.equal(hiDenied.route, null);
      assert.match(hiDenied.message, /अनुमति नहीं/);
    }

    // 4. Mid-draft navigation preserves active form values without discarding data
    const activeDraft = {
      formId: 'restaurant_food_offer',
      mode: 'GUIDED' as const,
      status: 'COLLECTING' as const,
      pendingField: 'preparedAt',
      missingFields: ['preparedAt', 'availableUntil', 'pickupAddress'],
      collectedValues: { itemName: 'Biryani', quantity: 5, unit: 'Kg' },
    };
    const midDraftNav = await generateChatbotReply({
      userId: 'rest-draft-nav',
      role: 'RESTAURANT_REPRESENTATIVE',
      input: {
        message: 'ప్రోఫైల్ ఓపెన్ చేయి',
        history: [],
        context: {
          currentRoute: '/restaurant/offers/new',
          activeFormId: 'restaurant_food_offer',
          draftSession: activeDraft,
        },
      },
    });
    assert.equal(midDraftNav.action, 'NAVIGATE');
    assert.equal(midDraftNav.route, '/restaurant/profile');
    assert.equal(midDraftNav.draftSession.collectedValues.itemName, 'Biryani');
    assert.equal(midDraftNav.draftSession.collectedValues.quantity, 5);

    // 5. LLM fallback structured NAVIGATE validates role allowlist & rejects invented routes
    mockOllamaJson({
      message: 'మీ డెలివరీ అప్‌డేట్‌లకు తీసుకెళ్తున్నాను.',
      language: 'te',
      intent: 'navigate',
      action: 'NAVIGATE',
      route: '/restaurant/updates',
    });
    const llmNavAllowed = await generateChatbotReply({
      userId: 'rest-llm-nav-ok',
      role: 'RESTAURANT_REPRESENTATIVE',
      input: { message: 'వెబ్‌లో డెలివరీ స్థితి చూపించు', history: [] },
    });
    assert.equal(llmNavAllowed.action, 'NAVIGATE');
    assert.equal(llmNavAllowed.route, '/restaurant/updates');

    mockOllamaJson({
      message: 'Opening admin panel.',
      language: 'en',
      intent: 'navigate',
      action: 'NAVIGATE',
      route: '/admin/verification',
    });
    const llmNavDenied = await generateChatbotReply({
      userId: 'rest-llm-nav-deny',
      role: 'RESTAURANT_REPRESENTATIVE',
      input: { message: 'Take me somewhere special', history: [] },
    });
    assert.equal(llmNavDenied.action, 'NONE');
    assert.equal(llmNavDenied.route, null);
    assert.match(llmNavDenied.message, /permission/i);
  });
});

describe('Ollama diagnostics, thinking stripping & HRIDAYA anti-hallucination', () => {
  test('warmUpOllamaModel uses configured URL/model, sends keep_alive=30m, and logs success', async () => {
    const infoLogs: string[] = [];
    const warnLogs: string[] = [];
    const origInfo = console.info;
    const origWarn = console.warn;
    console.info = (...args: unknown[]) => infoLogs.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => warnLogs.push(args.map(String).join(' '));

    let capturedUrl = '';
    let capturedBody: Record<string, unknown> = {};
    globalThis.fetch = (async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(JSON.stringify({ done: true, done_reason: 'load' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      await warmUpOllamaModel();
    } finally {
      console.info = origInfo;
      console.warn = origWarn;
    }

    assert.equal(capturedUrl, 'http://127.0.0.1:11434/api/generate');
    assert.equal(capturedBody.model, 'qwen3:4b');
    assert.equal(capturedBody.keep_alive, '30m');
    assert.equal(capturedBody.stream, false);
    assert.equal(warnLogs.length, 0);
    assert.ok(
      infoLogs.some((l) =>
        l.includes('Ollama warm-up started url=http://127.0.0.1:11434 model=qwen3:4b')
      )
    );
    assert.ok(
      infoLogs.some(
        (l) =>
          l.includes('Ollama warm-up succeeded url=http://127.0.0.1:11434 model=qwen3:4b') &&
          l.includes('duration=')
      )
    );
  });

  test('warmUpOllamaModel logs connection refused, timeout, and HTTP errors safely without crashing startup', async () => {
    const warnLogs: string[] = [];
    const origInfo = console.info;
    const origWarn = console.warn;
    console.info = () => undefined;
    console.warn = (...args: unknown[]) => warnLogs.push(args.map(String).join(' '));

    try {
      // 1. ECONNREFUSED wrapped inside fetch cause
      globalThis.fetch = (async () => {
        const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:11434'), {
          code: 'ECONNREFUSED',
        });
        throw Object.assign(new TypeError('fetch failed'), { cause });
      }) as typeof fetch;
      await warmUpOllamaModel();

      // 2. AbortError timeout
      globalThis.fetch = (async () => {
        throw Object.assign(new Error('The operation was aborted'), {
          name: 'AbortError',
        });
      }) as typeof fetch;
      await warmUpOllamaModel();

      // 3. Non-2xx HTTP error with model-not-found body
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: "model 'qwen3:4b' not found" }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;
      await warmUpOllamaModel();
    } finally {
      console.info = origInfo;
      console.warn = origWarn;
    }

    assert.ok(
      warnLogs.some(
        (l) =>
          l.includes('connection refused') &&
          l.includes('url=http://127.0.0.1:11434') &&
          l.includes('ECONNREFUSED')
      )
    );
    assert.ok(
      warnLogs.some(
        (l) =>
          l.includes('timed out') &&
          l.includes('url=http://127.0.0.1:11434') &&
          l.includes('model=qwen3:4b')
      )
    );
    assert.ok(
      warnLogs.some(
        (l) =>
          l.includes('HTTP 404') &&
          l.includes('url=http://127.0.0.1:11434') &&
          l.includes("model 'qwen3:4b' not found")
      )
    );
  });

  test('requestOllamaCompletion uses think=false, format=json, keep_alive=30m and falls back to Groq cleanly on failure without logging PII/keys', async () => {
    const loggedLines: string[] = [];
    const origInfo = console.info;
    const origWarn = console.warn;
    console.info = (...args: unknown[]) => loggedLines.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => loggedLines.push(args.map(String).join(' '));

    let ollamaBody: Record<string, unknown> = {};
    let groqCalled = false;
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if (url.includes('/api/chat')) {
        ollamaBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            message: { content: '', thinking: 'secret internal reasoning' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.groq.com')) {
        groqCalled = true;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    message: 'HRIDAYA connects donors with verified orphanages and old-age homes.',
                    language: 'en',
                    intent: 'general_query',
                    action: 'ANSWER',
                    route: null,
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    }) as typeof fetch;

    try {
      const result = await generateCompletionWithFallback({
        messages: [
          { role: 'system', content: 'System prompt' },
          { role: 'user', content: 'SECRET_USER_MESSAGE_PII_CHECK' },
        ],
      });
      assert.equal(ollamaBody.think, false);
      assert.equal(ollamaBody.format, 'json');
      assert.equal(ollamaBody.keep_alive, '30m');
      assert.equal(groqCalled, true);
      assert.equal(result.provider, 'groq');
      assert.ok(result.content.includes('HRIDAYA'));
    } finally {
      console.info = origInfo;
      console.warn = origWarn;
    }

    const joinedLogs = loggedLines.join('\n');
    assert.ok(!joinedLogs.includes('SECRET_USER_MESSAGE_PII_CHECK'));
    assert.ok(!joinedLogs.includes('test-groq-api-key-not-real'));
    assert.ok(!joinedLogs.includes('secret internal reasoning'));

    // Also verify direct requestOllamaCompletion succeeds on valid primary JSON
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          message: { content: '{"message":"OK"}' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;
    const directRes = await requestOllamaCompletion({
      messages: [{ role: 'user', content: 'Hi' }],
    });
    assert.equal(directRes, '{"message":"OK"}');
  });

  test('sanitizeAndValidateModelOutput strips paired and unclosed <think> tags and surrounding prose', () => {
    const pairedResult = sanitizeAndValidateModelOutput({
      rawText:
        '<think>Internal step-by-step chain of thought</think>\n```json\n{"message":"HRIDAYA connects donors and verified homes.","language":"en","intent":"general_query","action":"ANSWER","route":null}\n```',
      role: 'DONOR',
      intentCategory: 'GENERAL_QUERY',
      targetLanguage: 'en',
      provider: 'ollama',
    });
    assert.equal(
      pairedResult.message,
      'HRIDAYA connects donors and verified homes.'
    );
    assert.ok(!pairedResult.message.includes('think'));
    assert.ok(!pairedResult.message.includes('chain of thought'));

    const unclosedResult = sanitizeAndValidateModelOutput({
      rawText: '<think>Truncated unclosed reasoning without json output',
      role: 'DONOR',
      intentCategory: 'GENERAL_QUERY',
      targetLanguage: 'en',
      provider: 'ollama',
    });
    assert.ok(!unclosedResult.message.includes('Truncated'));
    assert.ok(!unclosedResult.message.includes('<think>'));
    assert.ok(unclosedResult.message.length > 0);
  });

  test('Explain HRIDAYA prompt contains authoritative platform context and anti-hallucination rules across languages', async () => {
    let capturedMessages: Array<{ role: string; content: string }> = [];
    globalThis.fetch = (async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      capturedMessages = body.messages ?? [];
      return new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              message:
                'HRIDAYA — A Little From You is a needs-driven donation and resource coordination platform connecting donors, community groups, and restaurants with verified orphanages and old-age homes.',
              language: 'en',
              intent: 'general_query',
              action: 'ANSWER',
              route: null,
            }),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const reply = await generateChatbotReply({
      userId: 'hridaya-explain-en',
      role: 'DONOR',
      input: { message: 'Explain HRIDAYA', history: [] },
    });

    const systemPrompt = capturedMessages[0]?.content ?? '';
    assert.ok(systemPrompt.includes('HRIDAYA — A Little From You'));
    assert.ok(systemPrompt.includes('NOT an HR software company'));
    assert.ok(systemPrompt.includes('Verified Orphanages'));
    assert.ok(systemPrompt.includes('Field Verification Officers'));
    assert.ok(
      systemPrompt.includes('NEVER claim HRIDAYA independently verified')
    );
    assert.equal(reply.action, 'ANSWER');
    assert.equal(reply.route, null);
    assert.ok(!/hr\s+software|employee\s+management/i.test(reply.message));

    // Confirm multilingual navigation + guided food donation flow remain intact
    const teNav = await generateChatbotReply({
      userId: 'hridaya-te-nav',
      role: 'RESTAURANT_REPRESENTATIVE',
      input: { message: 'నా హిస్టరీ పేజ్ కి వెళ్ళు', history: [] },
    });
    assert.equal(teNav.action, 'NAVIGATE');
    assert.equal(teNav.route, '/restaurant/history');
    assert.equal(teNav.language, 'te');

    const hiNav = await generateChatbotReply({
      userId: 'hridaya-hi-nav',
      role: 'DONOR',
      input: { message: 'मेरी प्रोफाइल दिखाओ', history: [] },
    });
    assert.equal(hiNav.action, 'NAVIGATE');
    assert.equal(hiNav.route, '/donor?tab=profile');
    assert.equal(hiNav.language, 'hi');
  });
});
