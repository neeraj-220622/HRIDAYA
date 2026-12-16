import assert from 'node:assert/strict';
import test from 'node:test';
import { detectChatLanguage, detectExplicitLanguageSwitch } from '../src/features/chatbot/chatbot.language';
import { handleCurrentFormAnswer, handleLocalChatCommand } from '../src/features/chatbot/chatbot.conversation';
import { sanitizeAndValidateModelOutput } from '../src/features/chatbot/chatbot.service';
import { postChatbotMessageSchema } from '../src/features/chatbot/chatbot.validator';
import { generateChatbotReply, resetChatbotRateLimiter } from '../src/features/chatbot/chatbot.service';
import { getApprovedChatRoute, isApprovedRoute } from '../../client/src/components/chatbot/chatbot.routes';
import { extractChatbotErrorMessage } from '../../client/src/components/chatbot/chatbot.errors';
import { CHAT_ACTION_REGISTRY, getRegisteredChatActions } from '../src/features/chatbot/chatbot.actionRegistry';

test('executable action registry exposes only registered forms and role-approved routes', () => {
  const donor = getRegisteredChatActions('DONOR');
  const institution = getRegisteredChatActions('INSTITUTION_REPRESENTATIVE');
  const restaurant = getRegisteredChatActions('RESTAURANT_REPRESENTATIVE');
  assert.ok(donor.some((action) => action.id === 'open-form:donor_direct_offer'));
  assert.ok(institution.some((action) => action.id === 'open-form:institution_create_need'));
  assert.ok(restaurant.some((action) => action.id === 'open-form:restaurant_food_offer'));
  assert.ok(donor.some((action) => action.target === '/donor?tab=profile' && action.category === 'NAVIGATION'));
  assert.equal(donor.some((action) => action.id.includes('update-profile')), false);
  assert.equal(CHAT_ACTION_REGISTRY.some((action) => action.target.includes('https://')), false);
  for (const action of CHAT_ACTION_REGISTRY.filter((item) => item.category === 'OPEN_FORM')) {
    assert.match(action.successCondition, /mounts and is visible/);
  }
});

test('role route registry resolves useful destinations and rejects unauthorized or arbitrary routes', () => {
  assert.equal(getApprovedChatRoute('DONOR', '/donor?tab=giving')?.label, 'Giving history');
  assert.equal(getApprovedChatRoute('DONOR', '/donor?tab=profile')?.label, 'Profile');
  assert.equal(isApprovedRoute('INSTITUTION_REPRESENTATIVE', '/institution/donations'), true);
  assert.equal(getApprovedChatRoute('RESTAURANT_REPRESENTATIVE', '/restaurant/offers/new')?.label, 'Create a food offer');
  assert.equal(isApprovedRoute('DONOR', '/institution/donations'), false);
  assert.equal(isApprovedRoute('DONOR', 'https://example.com'), false);
  assert.equal(isApprovedRoute('DONOR', '/donor?tab=profile&next=https://example.com'), false);
  assert.equal(isApprovedRoute('ADMIN', '/admin'), false);
});

test('chatbot error classification provides only relevant recovery actions', () => {
  const network = extractChatbotErrorMessage(Object.assign(new Error('network'), { isAxiosError: true, code: 'ERR_NETWORK' }));
  assert.equal(network.category, 'network');
  assert.equal(network.canRetry, true);
  assert.equal(network.canRefresh, true);
  const timeout = extractChatbotErrorMessage(Object.assign(new Error('timeout'), { isAxiosError: true, code: 'ECONNABORTED' }));
  assert.equal(timeout.category, 'timeout');
  assert.equal(timeout.canRetry, true);
  assert.equal(timeout.canRefresh, false);
  const provider = extractChatbotErrorMessage(Object.assign(new Error('provider'), {
    isAxiosError: true,
    response: { status: 503, data: { code: 'CHATBOT_PROVIDER_FAILURE' } },
  }));
  assert.equal(provider.category, 'provider_failure');
  assert.equal(provider.canRetry, true);
  assert.equal(provider.canRefresh, false);
  const auth = extractChatbotErrorMessage(Object.assign(new Error('expired'), {
    isAxiosError: true,
    response: { status: 401, data: { message: 'private server message' } },
  }));
  assert.equal(auth.category, 'auth_expired');
  assert.equal(auth.requiresSignIn, true);
  assert.equal(auth.message.includes('private server message'), false);
  const limited = extractChatbotErrorMessage(Object.assign(new Error('limited'), {
    isAxiosError: true,
    response: { status: 429, data: { code: 'CHATBOT_RATE_LIMITED' } },
  }));
  assert.equal(limited.category, 'rate_limit');
  assert.equal(limited.canRetry, true);
  const validation = extractChatbotErrorMessage(Object.assign(new Error('invalid'), {
    isAxiosError: true,
    response: { status: 400, data: { message: 'Internal details are not surfaced.' } },
  }));
  assert.equal(validation.category, 'validation');
  assert.equal(validation.canRetry, false);
  assert.equal(validation.message.includes('Internal details'), false);
});

test('language detection supports English, Telugu, Hindi, mixed Telugu-English and ambiguity', () => {
  assert.equal(detectChatLanguage('I need to donate food').language, 'en');
  assert.equal(detectChatLanguage('నాకు బియ్యం కావాలి').language, 'te');
  assert.equal(detectChatLanguage('मुझे खाना चाहिए').language, 'hi');
  const mixed = detectChatLanguage('naku rice kavali please');
  assert.equal(mixed.language, 'te');
  assert.equal(mixed.mixed, true);
  assert.equal(detectChatLanguage('ok').ambiguous, true);
  assert.equal(detectChatLanguage('ok', 'hi').language, 'hi');
  assert.equal(detectExplicitLanguageSwitch('switch to Hindi'), 'hi');
  assert.equal(detectExplicitLanguageSwitch('change language to Telugu'), 'te');
});

test('greetings, cancellation, help and approved navigation are local commands', () => {
  const hello = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'hello', language: 'en' }) });
  assert.equal(hello?.providerUsage.provider, 'local');
  assert.equal(hello?.action, 'ANSWER');
  const cancel = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'cancel', language: 'en' }) });
  assert.equal(cancel?.action, 'CANCEL_ACTION');
  const route = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'show my donations', language: 'en' }) });
  assert.equal(route?.action, 'NAVIGATE');
  assert.equal(route?.route, '/donor?tab=giving');
  const forbidden = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'create a need', language: 'en' }) });
  assert.equal(forbidden, null);
  const donorProfile = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'Take me to my profile', language: 'en' }) });
  assert.equal(donorProfile?.route, '/donor?tab=profile');
  const nearby = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'Show nearby institutions', language: 'en' }) });
  assert.equal(nearby?.route, '/donor?tab=explore&view=nearby');
  const institutionDonations = handleLocalChatCommand({ role: 'INSTITUTION_REPRESENTATIVE', input: postChatbotMessageSchema.parse({ message: 'Show donations', language: 'en' }) });
  assert.equal(institutionDonations?.route, '/institution/donations');
  const restaurantOffers = handleLocalChatCommand({ role: 'RESTAURANT_REPRESENTATIVE', input: postChatbotMessageSchema.parse({ message: 'Open food offers', language: 'en' }) });
  assert.equal(restaurantOffers?.route, '/restaurant/offers/new');
  const roleDenied = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'Open institution donations', language: 'en' }) });
  assert.equal(roleDenied, null);
  const info = handleLocalChatCommand({ role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'How can I donate?', language: 'en' }) });
  assert.equal(info, null);
});

test('model navigation rejects unregistered and other-role routes without a success claim', () => {
  const result = sanitizeAndValidateModelOutput(JSON.stringify({
    reply: 'Opening the admin page now.', action: 'NAVIGATE', route: '/admin',
  }), 'DONOR', undefined, 'en', {}, 'Open admin');
  assert.equal(result.action, 'ANSWER');
  assert.equal(result.route, null);
  assert.match(result.reply, /cannot open that page/i);
});

test('local greetings and navigation skip Groq; complex questions report provider usage metadata', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-only-not-a-provider-key';
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: 'Eligibility depends on the listed need.', action: 'ANSWER' }) } }], usage: { prompt_tokens: 120, completion_tokens: 12 } }), { status: 200 });
  }) as typeof fetch;
  try {
    resetChatbotRateLimiter();
    const local = await generateChatbotReply({ userId: 'local-test', role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'hello', language: 'en' }) });
    assert.equal(local.providerUsage.provider, 'local');
    assert.equal(calls, 0);
    const complex = await generateChatbotReply({ userId: 'complex-test', role: 'DONOR', input: postChatbotMessageSchema.parse({ message: 'What eligibility requirements apply to this need?', language: 'en' }) });
    assert.equal(complex.providerUsage.provider, 'groq');
    assert.equal(complex.providerUsage.promptTokens, 120);
    assert.equal(JSON.stringify(complex).includes('test-only-not-a-provider-key'), false);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    resetChatbotRateLimiter();
  }
});

test('simple quantity answer advances one registered field at a time and finishes with review', () => {
  const input = (message: string, values: Record<string, string | number | boolean>) => postChatbotMessageSchema.parse({
    message, language: 'en', context: {
      activeFormId: 'donor_direct_offer', conversationFormActive: true, formValues: values,
    },
  });
  const first = handleCurrentFormAnswer({ role: 'DONOR', input: input('25', {
    directCategory: 'FOOD', directItemName: 'Rice', directUnit: 'kg', directMethod: 'DELIVER_BY_DONOR', directDescription: 'Rice for families',
  }) });
  assert.deepEqual(first?.fieldUpdates, [{ field: 'directQuantity', value: 25 }]);
  assert.deepEqual(first?.missingFields, []);
  assert.equal(first?.action, 'FORM_READY');
  assert.ok(first?.reviewSummary?.some((entry) => entry.includes('Rice')));
});

test('invalid simple answer is not collected; restaurant temperature remains conditionally required', () => {
  const input = postChatbotMessageSchema.parse({ message: '0', language: 'en', context: {
    activeFormId: 'restaurant_food_offer', conversationFormActive: true,
    formValues: { foodCategory: 'COOKED_MEALS', itemName: 'Dal', unit: 'Meals', description: 'Prepared today', storageType: 'REFRIGERATED', pickupAddress: 'Main street', preferredDeliveryMethod: 'INSTITUTION_PICKUP', sealedPackaging: true },
  } });
  const result = handleCurrentFormAnswer({ role: 'RESTAURANT_REPRESENTATIVE', input });
  assert.equal(result?.fieldUpdates.length, 0);
  assert.ok(result?.reply.includes('at least 1'));
});

test('conditional restaurant temperature question appears after the last base required answer', () => {
  const input = postChatbotMessageSchema.parse({ message: '20', language: 'en', context: {
    activeFormId: 'restaurant_food_offer', conversationFormActive: true,
    formValues: { foodCategory: 'COOKED_MEALS', itemName: 'Dal', unit: 'Meals', description: 'Prepared today', storageType: 'REFRIGERATED', pickupAddress: 'Main street', preferredDeliveryMethod: 'INSTITUTION_PICKUP', sealedPackaging: true },
  } });
  const result = handleCurrentFormAnswer({ role: 'RESTAURANT_REPRESENTATIVE', input });
  assert.deepEqual(result?.fieldUpdates, [{ field: 'quantity', value: 20 }]);
  assert.deepEqual(result?.missingFields, ['storageTemperature']);
  assert.match(result?.reply ?? '', /storage temperature/i);
});

test('institution form uses the existing title, item, category, quantity, unit and date registry', () => {
  const input = postChatbotMessageSchema.parse({ message: '2026-12-31', language: 'en', context: {
    activeFormId: 'institution_create_need', conversationFormActive: true,
    formValues: { title: 'Winter supplies', description: 'Blankets for residents', urgency: 'HIGH', itemName: 'Blankets', category: 'CLOTHING', quantityRequired: 10, unit: 'pieces' },
  } });
  const result = handleCurrentFormAnswer({ role: 'INSTITUTION_REPRESENTATIVE', input });
  assert.deepEqual(result?.fieldUpdates, [{ field: 'requiredByDate', value: '2026-12-31' }]);
});

test('description drafts preserve the original and reject new factual claims', () => {
  const context = { activeFormId: 'institution_create_need', formValues: { description: 'Rice for local families' } };
  const safe = sanitizeAndValidateModelOutput(JSON.stringify({
    reply: 'Here is a draft to review.', action: 'DRAFT_DESCRIPTION', formId: 'institution_create_need',
    descriptionDraft: { field: 'description', text: 'Rice for local families.' },
  }), 'INSTITUTION_REPRESENTATIVE', context, 'en', {}, 'Improve grammar');
  assert.equal(safe.descriptionDraft?.original, 'Rice for local families');
  assert.deepEqual(safe.fieldUpdates, []);

  const unsafe = sanitizeAndValidateModelOutput(JSON.stringify({
    reply: 'Draft ready.', action: 'DRAFT_DESCRIPTION', formId: 'institution_create_need',
    descriptionDraft: { field: 'description', text: 'Fresh rice for local families, 500 kg.' },
  }), 'INSTITUTION_REPRESENTATIVE', context, 'en', {}, 'Make it clearer');
  assert.equal(unsafe.action, 'ASK_CLARIFICATION');
  assert.equal(unsafe.descriptionDraft, null);
  assert.ok(unsafe.rejectedFields.length > 0);

  const unsupportedFreshness = sanitizeAndValidateModelOutput(JSON.stringify({
    reply: 'Draft ready.', action: 'DRAFT_DESCRIPTION', formId: 'institution_create_need',
    descriptionDraft: { field: 'description', text: 'Fresh rice for local families' },
  }), 'INSTITUTION_REPRESENTATIVE', context, 'en', {}, 'Make the description more professional');
  assert.equal(unsupportedFreshness.action, 'ASK_CLARIFICATION');

  const conflict = sanitizeAndValidateModelOutput(JSON.stringify({
    reply: 'Draft ready.', action: 'DRAFT_DESCRIPTION', formId: 'institution_create_need',
    descriptionDraft: { field: 'description', text: 'Rice for 25 kg of local families.' },
  }), 'INSTITUTION_REPRESENTATIVE', { activeFormId: 'institution_create_need', formValues: { description: 'Rice for local families', quantityRequired: 20 } }, 'en', {}, 'Change quantity to 25 kg in the description');
  assert.equal(conflict.action, 'ASK_CLARIFICATION');
});

test('description enhancement resolves the registered active field for all three forms', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-description-key';
  const cases = [
    { role: 'DONOR' as const, formId: 'donor_direct_offer', field: 'directDescription', value: 'Rice for local families' },
    { role: 'RESTAURANT_REPRESENTATIVE' as const, formId: 'restaurant_food_offer', field: 'description', value: 'Prepared meals for local families' },
    { role: 'INSTITUTION_REPRESENTATIVE' as const, formId: 'institution_create_need', field: 'description', value: 'Rice needed for local families' },
  ];
  const prompts: string[] = [];
  globalThis.fetch = (async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
    prompts.push(body.messages[0].content);
    const prompt = body.messages[0].content;
    const match = prompt.match(/registered description field is ([^.]*)\./);
    const field = match?.[1] ?? 'description';
    const content = JSON.stringify({
      reply: 'Here is a draft to review.', action: 'DRAFT_DESCRIPTION', route: null,
      formId: cases.find((item) => prompt.includes(item.formId))?.formId,
      fieldUpdates: [], missingFields: [], descriptionDraft: { field, text: cases.find((item) => prompt.includes(item.formId))?.value ?? '' },
    });
    return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 50, completion_tokens: 20 } }), { status: 200 });
  }) as typeof fetch;

  try {
    for (const item of cases) {
      const response = await generateChatbotReply({
        userId: `description-${item.formId}`,
        role: item.role,
        input: postChatbotMessageSchema.parse({
          message: 'Improve the description.', language: 'en',
          context: { activeFormId: item.formId, formValues: { [item.field]: item.value } },
        }),
      });
      assert.equal(response.action, 'DRAFT_DESCRIPTION');
      assert.equal(response.descriptionDraft?.field, item.field);
      assert.equal(response.descriptionDraft?.original, item.value);
      assert.equal(response.fieldUpdates.length, 0);
    }
    assert.equal(prompts.length, 3);
    assert.match(prompts[0], /Current draft to modify: Rice for local families/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    resetChatbotRateLimiter();
  }
});

test('empty active description asks for details locally, and follow-up retains the original draft context', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-description-key';
  let promptText = '';
  globalThis.fetch = (async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
    promptText = body.messages[0].content;
    const userInstruction = body.messages.at(-1)?.content ?? '';
    const content = JSON.stringify({
      reply: 'Shorter draft ready.', action: 'DRAFT_DESCRIPTION', formId: 'donor_direct_offer', route: null,
      fieldUpdates: [], missingFields: [], descriptionDraft: { field: 'directDescription', text: /translate/i.test(userInstruction) ? 'స్థానిక కుటుంబాల కోసం బియ్యం' : 'Rice for local families' },
    });
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const empty = await generateChatbotReply({ userId: 'description-empty', role: 'DONOR', input: postChatbotMessageSchema.parse({
      message: 'Improve the description.', language: 'en', context: { activeFormId: 'donor_direct_offer', formValues: { directDescription: '' } },
    }) });
    assert.equal(empty.action, 'ASK_CLARIFICATION');
    assert.equal(empty.formId, 'donor_direct_offer');

    const followup = await generateChatbotReply({ userId: 'description-followup', role: 'DONOR', input: postChatbotMessageSchema.parse({
      message: 'Make it shorter.', language: 'en', context: {
        activeFormId: 'donor_direct_offer', formValues: { directDescription: 'Rice for local families' },
        descriptionDraft: { formId: 'donor_direct_offer', field: 'directDescription', original: 'Rice for families in the local area', text: 'Rice for local families' },
      },
    }) });
    assert.equal(followup.descriptionDraft?.original, 'Rice for families in the local area');
    assert.match(promptText, /Retained original description .* Rice for families in the local area/);
    assert.match(promptText, /Current draft to modify: Rice for local families/);

    const translated = await generateChatbotReply({ userId: 'description-translate', role: 'DONOR', input: postChatbotMessageSchema.parse({
      message: 'Translate it into Telugu.', language: 'en', context: {
        activeFormId: 'donor_direct_offer', activeFormMounted: true,
        formValues: { directDescription: 'Rice for local families' },
        descriptionDraft: { formId: 'donor_direct_offer', field: 'directDescription', original: 'Rice for families in the local area', text: 'Rice for local families' },
      },
    }) });
    assert.match(promptText, /Respond in Telugu/);
    assert.equal(translated.descriptionDraft?.text, 'స్థానిక కుటుంబాల కోసం బియ్యం');
    assert.equal(translated.descriptionDraft?.original, 'Rice for families in the local area');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    resetChatbotRateLimiter();
  }
});

test('model field patches cannot overwrite manual edits without an explicit correction request', () => {
  const result = sanitizeAndValidateModelOutput(JSON.stringify({
    reply: 'Updated the quantity.', action: 'UPDATE_FIELD', formId: 'donor_direct_offer',
    fieldUpdates: [{ field: 'directQuantity', value: 25 }],
  }), 'DONOR', {
    activeFormId: 'donor_direct_offer',
    formValues: { directItemName: 'Rice', directQuantity: 20 },
    manuallyEditedFields: ['directQuantity'],
  }, 'en', {}, 'Please fill this offer');
  assert.deepEqual(result.fieldUpdates, []);
  assert.equal(result.rejectedFields[0]?.field, 'directQuantity');
});

test('nested chatbot form context and message lengths are bounded', () => {
  assert.throws(() => postChatbotMessageSchema.parse({
    message: 'Hello', context: { activeFormId: 'donor_direct_offer', formValues: { note: 'x'.repeat(1001) } },
  }));
  assert.throws(() => postChatbotMessageSchema.parse({
    message: 'Hello', context: { formValues: Object.fromEntries(Array.from({ length: 31 }, (_, index) => [`field${index}`, 'x'])) },
  }));
});
