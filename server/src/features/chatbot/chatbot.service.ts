import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { UserRole } from '../../models/user.model';
import {
  AIProviderName,
  ChatCompletionMessage,
  generateCompletionWithFallback,
  RecoverableProviderError,
} from './aiProvider.service';
import {
  buildDraftSummaryItems,
  computeMissingRequiredFields,
  DraftSummaryItem,
  FormDefinition,
  getFormDefinitionForRole,
  isFieldValidAndPresent,
  resolveSupportedFormForContext,
  ValidatedFieldUpdate,
  validateProposedFieldUpdates,
} from './chatbot.formRegistry';
import {
  DEFAULT_CHATBOT_TIMEZONE,
  extractCalendarDateOnly,
  extractDateTimeUpdates,
  resolveSafeTimeZone,
} from './dateTimeParser';
import {
  CHATBOT_ACTIONS,
  ChatbotAction,
  ChatbotIntentCategory,
  ChatbotLanguage,
  detectLanguageFromText,
  DraftMode,
  DraftSessionState,
  getAllowedRoutesForRole,
  normalizeLanguageCode,
  PostChatbotMessageInput,
  rawModelResponseSchema,
} from './chatbot.validator';
import {
  classifyMessageIntent,
  getNavigationResponseText,
  inferTargetFormIdForRole,
  IntentCategory,
  isAffirmativeConfirmation,
  isCreateOrFillDonationIntent,
  isExplicitCorrectionOrContrast,
} from './intentClassifier';
import {
  extractAffirmativeReplacementSegment,
  extractMultilingualQuantityAndUnit,
} from './numberParser';

export interface ChatbotTimings {
  backendProcessMs: number;
  ollamaMs?: number;
  groqMs?: number;
  totalMs: number;
}

export interface ChatbotReplyData {
  message: string;
  reply: string;
  language: ChatbotLanguage;
  intent: string;
  intentCategory: ChatbotIntentCategory;
  mode: DraftMode;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ValidatedFieldUpdate[];
  missingFields: string[];
  rejectedFields: Array<{ field: string; reason: string }>;
  populateConfirmed: boolean;
  draftSession: DraftSessionState;
  draftSummary: DraftSummaryItem[];
  provider: AIProviderName;
  timings: ChatbotTimings;
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;
const MAX_LLM_HISTORY_MESSAGES = 6;

const LANGUAGE_LABELS: Record<ChatbotLanguage, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी, Devanagari script)',
  te: 'Telugu (తెలుగు, Telugu script)',
};

const FALLBACK_UNAVAILABLE_MESSAGES: Record<ChatbotLanguage, string> = {
  en: "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.",
  hi: 'मुझे अभी कनेक्ट करने में समस्या आ रही है। आप अभी भी सामान्य डैशबोर्ड का उपयोग करके HRIDAYA नेविगेट कर सकते हैं।',
  te: 'ప్రస్తుతం కనెక్ట్ చేయడంలో సమస్య ఎదురవుతోంది. మీరు ఇప్పటికీ సాధారణ డ్యాష్‌బోర్డ్ ద్వారా HRIDAYA ను ఉపయోగించవచ్చు.',
};

const ACCESS_DENIED_MESSAGES: Record<ChatbotLanguage, string> = {
  en: 'You do not have permission to access that section with your current account role.',
  hi: 'आपकी वर्तमान भूमिका के साथ आपको उस अनुभाग तक पहुँचने की अनुमति नहीं है।',
  te: 'మీ ప్రస్తుత ఖాతా పాత్రతో ఆ విభాగాన్ని యాక్సెస్ చేయడానికి మీకు అనుమతి లేదు.',
};

const CONFIRM_PROMPT_MESSAGES: Record<ChatbotLanguage, string> = {
  en: 'Here are your details. Would you like me to fill the form with these details?',
  hi: 'यहाँ आपके विवरण हैं। क्या आप चाहते हैं कि मैं इन विवरणों से फ़ॉर्म भर दूँ?',
  te: 'మీ వివరాలు ఇక్కడ ఉన్నాయి. ఈ వివరాలతో నేను ఫారమ్ నింపాలా?',
};

const POPULATED_MESSAGES: Record<ChatbotLanguage, string> = {
  en: 'Prepared your donation details and applying them to the form. Please review every field carefully and click Submit when ready.',
  hi: 'आपके विवरण तैयार हैं और फ़ॉर्म में लागू किए जा रहे हैं। कृपया सबमिट करने से पहले सभी जानकारी जांच लें।',
  te: 'మీ వివరాలు సిద్ధంగా ఉన్నాయి మరియు ఫారమ్‌లో నింపబడుతున్నాయి. దయచేసి Submit చేసే ముందు అన్ని వివరాలను సరిచూసుకోండి.',
};

const EDIT_PROMPT_MESSAGES: Record<ChatbotLanguage, string> = {
  en: 'No problem! Tell me which detail you would like to change.',
  hi: 'कोई बात नहीं! बताइए आप कौन-सी जानकारी बदलना चाहते हैं?',
  te: 'పర్వాలేదు! మీరు ఏ వివరాలను మార్చాలనుకుంటున్నారో చెప్పండి.',
};

const CANCELLED_MESSAGES: Record<ChatbotLanguage, string> = {
  en: 'I have cancelled this donation draft. Let me know whenever you want to start fresh or go somewhere else.',
  hi: 'मैंने यह दान ड्राफ्ट रद्द कर दिया है। जब भी आप फिर से शुरू करना या कहीं और जाना चाहें, मुझे बताएं।',
  te: 'నేను ఈ విరాళం డ్రాఫ్ట్‌ను రద్దు చేశాను. మీరు మళ్లీ ప్రారంభించాలనుకున్నప్పుడు లేదా వేరే పేజీకి వెళ్లాలనుకున్నప్పుడు చెప్పండి.',
};

const SWITCH_CONFIRM_MESSAGES: Record<
  ChatbotLanguage,
  (currentTitle: string, nextTitle: string) => string
> = {
  en: (cur, next) =>
    `You already have details prepared for "${cur}". Would you like to discard that draft and switch to "${next}"?`,
  hi: (cur, next) =>
    `आपके पास पहले से "${cur}" के लिए विवरण तैयार हैं। क्या आप उस ड्राफ्ट को छोड़कर "${next}" शुरू करना चाहते हैं?`,
  te: (cur, next) =>
    `మీరు ఇప్పటికే "${cur}" కోసం వివరాలు సిద్ధం చేశారు. ఆ డ्राఫ్ట్ వదిలేసి "${next}" కు మారాలా?`,
};

const ROLE_BRIEF_CONTEXT: Record<string, string> = {
  DONOR:
    'DONOR routes: /donor (home), /donor?action=donate (direct donation modal), /donor?action=occasion (Celebrate with Purpose), /donor?tab=explore (needs & nearby institutions), /donor?tab=community (clothing drives), /donor?tab=giving (my donations & history), /donor?tab=profile.',
  COMMUNITY_REPRESENTATIVE:
    'COMMUNITY_REPRESENTATIVE routes: /donor (home), /donor?action=donate (donation modal), /donor?tab=explore (needs), /donor?tab=community (drives), /donor?tab=giving (my donations & history), /donor?tab=profile.',
  INSTITUTION_REPRESENTATIVE:
    'INSTITUTION_REPRESENTATIVE routes: /institution/dashboard, /institution/requests, /institution/requests/new (create need), /institution/donations (received donations), /institution/offers (restaurant food offers), /institution/history, /institution/profile, /institution/pending.',
  RESTAURANT_REPRESENTATIVE:
    'RESTAURANT_REPRESENTATIVE routes: /restaurant, /restaurant/explore, /restaurant/search, /restaurant/offers/new (create surplus food offer), /restaurant/donations (my food donations), /restaurant/history, /restaurant/updates, /restaurant/profile, /restaurant/status.',
};

const ESSENTIAL_FIELD_LABELS: Record<
  string,
  Record<ChatbotLanguage, string>
> = {
  directItemName: {
    en: 'item to donate',
    hi: 'दान करने वाली वस्तु',
    te: 'దానం చేసే వస్తువు',
  },
  itemName: {
    en: 'food item name',
    hi: 'खाद्य सामग्री का नाम',
    te: 'ఆహార పదార్థం పేరు',
  },
  directQuantity: {
    en: 'quantity',
    hi: 'मात्रा',
    te: 'పరిమాణం',
  },
  quantity: {
    en: 'quantity',
    hi: 'मात्रा',
    te: 'పరిమాణం',
  },
  _pickupAddress: {
    en: 'pickup address',
    hi: 'पिकअप पता',
    te: 'పికప్ చిరునామా',
  },
  pickupAddress: {
    en: 'pickup address',
    hi: 'पिकअप पता',
    te: 'పికప్ చిరునామా',
  },
  _availableUntil: {
    en: 'available-until time',
    hi: 'उपलब्धता समय',
    te: 'ఎప్పటి వరకు అందుబాటులో ఉంటుందో ఆ సమయం',
  },
  availableUntil: {
    en: 'available-until date and time',
    hi: 'उपलब्धता तिथि और समय',
    te: 'ఎప్పటి వరకు అందుబాటులో ఉంటుందో ఆ తేదీ, సమయం',
  },
  _preparedAt: {
    en: 'preparation time',
    hi: 'तैयार करने का समय',
    te: 'తయారు చేసిన సమయం',
  },
  preparedAt: {
    en: 'preparation time',
    hi: 'तैयार करने का समय',
    te: 'తయారు చేసిన సమయం',
  },
};

const userRequestTimestamps = new Map<string, number[]>();
const IDEMPOTENCY_TTL_MS = 5 * 60 * 1000;
const IDEMPOTENCY_MAX_ENTRIES = 200;
const chatbotIdempotencyCache = new Map<
  string,
  { expiresAt: number; reply: ChatbotReplyData }
>();

export function resetChatbotIdempotencyCache(): void {
  chatbotIdempotencyCache.clear();
}

export function resetChatbotRateLimiter(): void {
  userRequestTimestamps.clear();
  chatbotIdempotencyCache.clear();
}

export function enforceChatbotRateLimit(
  userId: string,
  nowMs = Date.now(),
  maxRequests = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS
): void {
  const existing = userRequestTimestamps.get(userId) ?? [];
  const recent = existing.filter((ts) => nowMs - ts < windowMs);
  if (recent.length >= maxRequests) {
    userRequestTimestamps.set(userId, recent);
    throw new AppError(
      'You are sending messages too quickly. Please wait a moment before trying again.',
      429,
      'CHATBOT_RATE_LIMITED'
    );
  }
  recent.push(nowMs);
  userRequestTimestamps.set(userId, recent);
}

function createEmptyDraftSession(mode: DraftMode = 'GUIDED'): DraftSessionState {
  return {
    formId: null,
    mode,
    status: 'IDLE',
    collectedValues: {},
  };
}

function detectAutonomousModeIntent(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b(on your own|by yourself|auto[\s-]?fill|prepare (the|my) (donation|offer|need|form)|fill (the|my) (donation|offer|need|form) (for me|automatically|yourself))\b/i.test(
      lower
    ) ||
    /अपनी तरफ से|अपने आप|खुद भर/i.test(message) ||
    /మీరే|స్వయంగా|ఆటో/i.test(message)
  );
}

function extractSafeFormInitValues(
  formDef: FormDefinition,
  formValues?: Record<string, unknown>,
  manuallyEditedFields?: readonly string[],
  now = new Date(),
  timeZone = DEFAULT_CHATBOT_TIMEZONE
): Record<string, unknown> {
  if (!formValues) return {};
  const manualSet = new Set(manuallyEditedFields ?? []);
  const nonDefaultTextFields = new Set([
    'itemName',
    'directItemName',
    'title',
    'description',
    'directDescription',
    'occasionDate',
    'requiredByDate',
    'pickupAddress',
    'pickupWindowLabel',
  ]);
  const candidateUpdates: Array<{
    field: string;
    value: string | number | boolean | null;
  }> = [];

  for (const fieldDef of formDef.fields) {
    if (!manualSet.has(fieldDef.id) && !nonDefaultTextFields.has(fieldDef.id)) {
      continue;
    }
    const val = formValues[fieldDef.id];
    if (val === undefined || val === null || val === '') continue;
    candidateUpdates.push({
      field: fieldDef.id,
      value: val as string | number | boolean | null,
    });
  }

  if (candidateUpdates.length === 0) return {};
  const validated = validateProposedFieldUpdates({
    formDef,
    updates: candidateUpdates,
    allowOverwriteManual: true,
    now,
    timeZone,
  });

  const out: Record<string, unknown> = {};
  for (const upd of validated.accepted) {
    out[upd.field] = upd.value;
  }
  return out;
}

function isVagueLocation(loc: string): boolean {
  const lower = loc.trim().toLowerCase();
  return (
    /^(nearby|here|there|somewhere|home|my place|my house|anywhere|around here|local)$/i.test(
      lower
    ) || lower.length < 3
  );
}

function isSuspectAsrAddressText(candidate: string, speechConfidence?: number): boolean {
  if (typeof speechConfidence === 'number' && speechConfidence < 0.68) {
    return true;
  }
  // Known phonetic ASR mistranscription patterns (never invent proper names; ask confirmation instead)
  if (/బిగ్\s*సైజ్\s*మినీ\s*మై|సైజ్\s*మినీ/iu.test(candidate)) {
    return true;
  }
  return false;
}

function extractAddressCandidate(
  message: string,
  awaitingAddress: boolean,
  speechConfidence?: number
): { address: string; uncertain: boolean } | null {
  const explicitPatterns = [
    /(?:change|update|set|modify)\s+(?:only\s+)?(?:the\s+)?(?:pickup\s+)?(?:address|location)\s+(?:to|as|is)\s+([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s,.\-\/#&']{2,220}?)(?=\s*(?:,?\s*(?:and\s+(?:quantity|item|available|prepared)|\b(?:available|until|till|before|tomorrow|today|prepared|cooked)\b|\d+\s*(?:am|pm))|$))/giu,
    /(?:\b(?:pickup\s+)?(?:address|location)\s*(?:is|was|to|as|:|-)\s*|\bpickup\s+(?:location|at|from)\s*[:\-]?\s*|\b(?:at|in|from)\s+|(?:पिकअप\s*)?पता\s*(?:बदलकर\s*)?(?:है|:|-)?\s*|(?:పికప్\s*)?(?:చిరునామా|అడ్రస్)(?:ను|ని)?\s*(?:ఇది|:|-)?\s*)([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s,.\-\/#&']{2,220}?)(?=\s*(?:,\s*(?:at|in)\s+[\p{Lu}]|,?\s*(?:and\s+(?:quantity|item|available|prepared)|\b(?:available|until|till|before|tomorrow|today|prepared|cooked)\b|for\s+my|\d+\s*(?:am|pm)|(?:पर|में|को)?\s*(?:कर\s*दो|बदल\s*दो|सेट\s*करो)|(?:కి|కు|గా)?\s*(?:మార్చు|మార్చండి))|$))/giu,
  ];

  for (const regex of explicitPatterns) {
    for (const match of message.matchAll(regex)) {
      const candidate = match[1]?.trim().replace(/[.,।]+$/, '') ?? '';
      const lowerCand = candidate.toLowerCase();
      const looksLikeNonAddressCommand =
        /\b(it\s+as\s+it\s+is|as\s+it\s+is|unchanged|no\s+modification|no\s+need)\b|అలాగే\s*ఉంచ|ఏ[మీమి]\s*మార్చ|ऐसे\s*ही\s*रहने|मत\s*बदलो/i.test(
          lowerCand
        );
      if (
        candidate &&
        !looksLikeNonAddressCommand &&
        !isVagueLocation(candidate) &&
        !/^(my\s+restaurant|restaurant|home|house|orphans?|orphanage|hridaya|food|rice|wheat|\d+\s*(?:kg|am|pm))$/i.test(
          candidate
        )
      ) {
        return {
          address: candidate,
          uncertain: isSuspectAsrAddressText(candidate, speechConfidence),
        };
      }
    }
  }

  // Telugu / Hindi suffix address modifications (SOV word order):
  // e.g. "బిగ్ సైజ్ మినీ మై స్కూల్ సుజాతనగర్ పెందుర్తి విశాఖపట్నం కి మార్చు" or "गांधी नगर, विजयवाड़ा कर दो"
  const suffixPatterns = [
    /^(?:(?:పికప్\s*)?(?:చిరునామా|అడ్రస్)(?:ను|ని)?\s+)?([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s,.\-\/#&']{3,220}?)\s*(?:కి|కు|గా)?\s*(?:మార్చు|మార్చండి|పెట్టు|సెట్\s*చేయి)[.।?!\s]*$/iu,
    /^(?:(?:पिकअप\s*)?पता(?:\s*को)?\s+)?([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s,.\-\/#&']{3,220}?)\s*(?:पर|में|को)?\s*(?:कर\s*दो|बदल\s*दो|सेट\s*करो|बदलो)[.।?!\s]*$/iu,
  ];
  for (const suffixRe of suffixPatterns) {
    const m = message.trim().match(suffixRe);
    if (m?.[1]) {
      const candidate = m[1].trim().replace(/[.,।]+$/, '');
      const looksLikeOtherFieldOrKeep =
        /(?:పరిమాణం|మాత్రా|मात्रा|కేజీ|కిలో|किलो|గంటల|बजे|అలాగే\s*ఉంచ|ఏ[మీమి]\s*మార్చ|ऐसे\s*ही|मत\s*बदलो|తయారు\s*సమయం|तैयारी\s*का\s*समय)/iu.test(
          candidate
        ) ||
        /\b(?:kg|kgs|meals|packs|am|pm)\b/i.test(candidate);
      if (candidate.length >= 4 && !looksLikeOtherFieldOrKeep && !isVagueLocation(candidate)) {
        return {
          address: candidate,
          uncertain: isSuspectAsrAddressText(candidate, speechConfidence),
        };
      }
    }
  }

  if (awaitingAddress) {
    const cleaned = message.trim().replace(/[.,।]+$/, '');
    const lower = cleaned.toLowerCase();
    const looksLikeTimeOrQty =
      /^\d+\s*(am|pm|kg|packets|meals|pieces|litres)$/i.test(cleaned) ||
      /^(tomorrow|today|morning|evening|afternoon|night)$/i.test(cleaned);
    const looksLikeQuestion =
      /\?\s*$/.test(message.trim()) ||
      /^(?:what|how|where|when|why|who|which|can|could|will|would|did|does|is|are)\b/i.test(
        lower
      );
    const looksLikeKeepOrSubmit =
      /\b(keep\s+(?:it|that|this|the\s+\w+)|as\s+it\s+is|unchanged|no\s+(?:need\s+(?:of|for)\s+)?modif|don'?t\s+change|do\s+not\s+change|same\s+as|leave\s+.*(?:unchanged|alone)|publish|published|submit|ahead|go\s+ahead|finish\s+(?:the\s+)?form|ready\s+to\s+submit)\b/i.test(
        lower
      ) ||
      /(?:ऐसे\s*ही|वैसा\s*ही|पहले\s*जैसा)\s*(?:रख|रहने\s*दो)|कुछ\s*बदलने\s*की\s*(?:जरूरत|आवश्यकता)\s*नहीं|मत\s*बदलो|सबमिट|पब्लिश|అలాగే\s*ఉంచ|ఉండనివ్వు|ఏ[మీమి]\s*మార్చ|మార్చవద్దు|సబ్మిట్|పబ్లిష్/i.test(
        message
      );
    const looksLikeCommand =
      /\b(donate|want to|like to|fill|prepare|change|update|make it|preparation|available|open|show|take me|go to|navigate|cancel)\b|दान|దానం/i.test(
        cleaned
      );

    if (
      !looksLikeTimeOrQty &&
      !looksLikeQuestion &&
      !looksLikeKeepOrSubmit &&
      !looksLikeCommand &&
      !isVagueLocation(cleaned) &&
      cleaned.length >= 3
    ) {
      const hasStrongAddressCue =
        /(\d|\/|,|\b(?:road|rd|street|st|lane|nagar|colony|puram|patnam|vada|halli|pet|palli|circle|junction|bridge|preschool|school|college|hospital|hotel|restaurant|apartment|building|entrance|gate|floor|block|sector|phase|near|beside|besides|behind|opposite|front|pin|pincode)\b|నగర్|రోడ్|కాలనీ|పురం|పట్నం|పాఠశాల|స్కూల్|విశాఖపట్నం|విజయవాడ|హైదరాబాద్|नगर|रोड|कॉलोनी|स्कूल|विजयवाड़ा)/iu.test(
          cleaned
        );
      const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
      const uncertain =
        isSuspectAsrAddressText(cleaned, speechConfidence) ||
        (!hasStrongAddressCue && wordCount > 4);
      return { address: cleaned, uncertain };
    }
  }

  return null;
}

function extractAddressFromText(
  message: string,
  awaitingAddress: boolean,
  speechConfidence?: number
): string | null {
  const res = extractAddressCandidate(message, awaitingAddress, speechConfidence);
  return res && !res.uncertain ? res.address : null;
}

const KNOWN_ITEM_MAPPINGS: ReadonlyArray<{
  pattern: RegExp;
  label: string;
  donorCategory: string;
  foodCategory?: 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';
  isFood: boolean;
  isCookedFood: boolean;
}> = [
  {
    pattern: /\b(cooked\s+rice|steamed\s+rice|fried\s+rice)\b|पका\s*(?:हुआ\s*)?चावल|వండిన\s*అన్నం|వండిన\s*బియ్యం|అన్నం/i,
    label: 'Cooked Rice',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(raw\s+rice)\b|कच्चा\s*चावल|ముడి\s*బియ్యం|పచ్చి\s*బియ్యం/i,
    label: 'Raw Rice',
    donorCategory: 'FOOD',
    foodCategory: 'RAW_INGREDIENTS',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(rice)\b|चावल|బియ్యం/i,
    label: 'Rice',
    donorCategory: 'FOOD',
    foodCategory: 'RAW_INGREDIENTS',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(wheat\s+flour|atta)\b|आटा|गेहूं\s*का\s*आटा|గోధుమ\s*పిండి/i,
    label: 'Wheat Flour',
    donorCategory: 'GROCERIES',
    foodCategory: 'RAW_INGREDIENTS',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(wheat)\b|गेहूं|గోధుమలు/i,
    label: 'Wheat',
    donorCategory: 'GROCERIES',
    foodCategory: 'RAW_INGREDIENTS',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(chicken\s+biryani)\b|चिकन\s*बिरयानी|చికెన్\s*బిర్యానీ/i,
    label: 'Chicken Biryani',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(mutton\s+biryani|egg\s+biryani|veg(?:etable)?\s+biryani|dum\s+biryani)\b|वेज\s*बिरयानी|మటన్\s*బిర్యానీ|వెజ్\s*బిర్యానీ/i,
    label: 'Biryani',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(biryani)\b|बिरयानी|బిర్యానీ/i,
    label: 'Biryani',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(veg(?:etable)?\s+pul[au]o|pul[au]o)\b|पुलाव|పులావ్/i,
    label: 'Vegetable Pulao',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(idli|idly)\b|इडली|ఇడ్లీ|ఇడ్లీలు/i,
    label: 'Idli',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(dosa)\b|डोसा|दोसा|దోస|దోసెలు?/i,
    label: 'Dosa',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(chapati|chappati|roti|paratha|poori|puri)\b|चपाती|रोटी|पराठा|पूरी|చపాతీ|రొట్టె|పూరీ/i,
    label: 'Chapati',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(dal|sambar|rasam|khichdi|pongal|upma|poha|curries|curry)\b|दाल|सब्जी|सांभर|खिचड़ी|పప్పు|కూర|సాంబార్|పులిహోర|ఉప్మా/i,
    label: 'Dal & Curries',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(cooked\s+food|cooked\s+meals?|hot\s+meals?|meals?)\b|भोजन|खाना|వండిన\s*ఆహారం|ఆహారం/i,
    label: 'Cooked Meals',
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: true,
  },
  {
    pattern: /\b(vegetables?|veggies)\b/i,
    label: 'Vegetables',
    donorCategory: 'GROCERIES',
    foodCategory: 'RAW_INGREDIENTS',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(biscuits?|snacks?|packed\s+food|packaged\s+food|bread)\b/i,
    label: 'Packed Snacks',
    donorCategory: 'FOOD',
    foodCategory: 'PACKED_FOOD',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(groceries|grains|pulses|lentils|sugar|oil|flour)\b|किराना|సరుకులు/i,
    label: 'Groceries',
    donorCategory: 'GROCERIES',
    foodCategory: 'RAW_INGREDIENTS',
    isFood: true,
    isCookedFood: false,
  },
  {
    pattern: /\b(books?|notebooks?|stationery|textbooks?)\b|किताब|पुस्तक|పుస్తకాలు/i,
    label: 'Books',
    donorCategory: 'EDUCATION',
    isFood: false,
    isCookedFood: false,
  },
  {
    pattern: /\b(cloth|clothes|clothing|shirts?|pants?|blankets?|sweaters?|sarees?)\b|कपड़े|कंबल|బట్టలు|దుప్పట్లు/i,
    label: 'Clothes',
    donorCategory: 'CLOTHING',
    isFood: false,
    isCookedFood: false,
  },
  {
    pattern: /\b(medicines?|first\s+aid|tablets?)\b|दवाई|दवा|మందులు/i,
    label: 'Medicines',
    donorCategory: 'MEDICINE',
    isFood: false,
    isCookedFood: false,
  },
  {
    pattern: /\b(hygiene|soap|sanitary|sanitizer|diapers?|toothpaste)\b/i,
    label: 'Hygiene Essentials',
    donorCategory: 'HYGIENE',
    isFood: false,
    isCookedFood: false,
  },
];

function classifyFoodCategoryIndependently(text: string): {
  donorCategory: string;
  foodCategory?: 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';
  isFood: boolean;
  isCookedFood: boolean;
} {
  const isFreshlyPrepared =
    /\b(freshly\s+prepared|cooked|hot\s+meals?|prepared\s+meals?)\b/i.test(text);

  if (
    /\b(raw\s+rice|raw\s+ingredients?|wheat(?:\s+flour)?|atta|flour|grains?|pulses?|lentils?|vegetables?|veggies|fruits?|groceries|rations?|sugar|oil)\b|चावल|गेहूं|సరుకులు|బియ్యం|గోధుమలు/i.test(
      text
    ) &&
    !isFreshlyPrepared
  ) {
    return {
      donorCategory: /\brice\b|चावल|బియ్యం/i.test(text) ? 'FOOD' : 'GROCERIES',
      foodCategory: 'RAW_INGREDIENTS',
      isFood: true,
      isCookedFood: false,
    };
  }

  if (
    /\b(packed|packaged|biscuits?|snacks?|cookies|bread|chips|sealed\s+packs?)\b/i.test(
      text
    )
  ) {
    return {
      donorCategory: 'FOOD',
      foodCategory: 'PACKED_FOOD',
      isFood: true,
      isCookedFood: false,
    };
  }

  if (
    isFreshlyPrepared ||
    /\b(biryani|pul[au]o|idli|idly|dosa|chapati|chappati|roti|paratha|poori|puri|pongal|upma|khichdi|sambar|rasam|dal|curries|curry|sabzi|paneer|korma|meals?)\b|बिरयानी|भोजन|खाना|బిర్యానీ|వండిన/i.test(
      text
    )
  ) {
    return {
      donorCategory: 'FOOD',
      foodCategory: 'COOKED_MEALS',
      isFood: true,
      isCookedFood: true,
    };
  }

  return {
    donorCategory: 'FOOD',
    foodCategory: 'COOKED_MEALS',
    isFood: true,
    isCookedFood: false,
  };
}

function titleCaseFoodName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractFreeformItemAfterQuantity(message: string): string | null {
  const qtyPattern =
    /(?:-?\d+(?:\.\d+)?)\s*(?:kg|kgs|kilograms?|kilo|litres?|liters?|l\b|packets?|packs?|plates?|servings?|portions?|meals?|pieces?|pcs|sets?|boxes?|kits?|units?|किलोग्राम|किलो|किग्रा|लीटर|पैकेट|प्लेट|थाली|కిలోలు|కిలోల|కిలో|కేజీలు|కేజీల|కేజీ|కేజి|లీటర్లు|లీటర్ల|లీటర్|ప్యాకెట్లు|ప్యాకెట్ల|ప్యాకెట్|ప్లేట్లు|ప్లేట్ల|ప్లేట్|మీల్స్)\s+(?:of\s+)?([\p{L}][\p{L}\p{M}\s\-'&]{1,48}?)(?=\s*(?:[,.;?!]|\b(?:at|in|from|available|until|till|before|(?:prepared|cooked)\s+(?:at|on|around|today|tomorrow|yesterday|now)|tomorrow|today|what\s+can|what\s+should|i\s+want|i\s+would|to\s+donate|for\s+donation|for\s+my)\b|ఉంది|ఉన్నాయి|దానం|చేయాలి|है|हैं|दान|$))/iu;
  const m = message.match(qtyPattern);
  if (!m?.[1]) return null;
  const candidate = m[1]
    .replace(/^(?:freshly\s+prepared|just\s+prepared|freshly\s+cooked|just\s+cooked)\s+/i, '')
    .trim();
  if (
    /^(food|surplus\s+food|donation|items?|something|it|this|that|donor|meals?|లు|ల|కు|కి)$/i.test(
      candidate
    ) ||
    candidate.length < 2
  ) {
    return null;
  }
  if (/^(cooked\s+rice)$/i.test(candidate)) {
    return 'Cooked Rice';
  }
  if (/^(rice)$/i.test(candidate)) {
    return 'Rice';
  }
  return titleCaseFoodName(candidate);
}

function inferItemMetadata(
  rawText: string,
  preserveScript = true
): {
  itemName: string;
  donorCategory: string;
  foodCategory?: 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';
  isFood: boolean;
  isCookedFood: boolean;
} | null {
  for (const entry of KNOWN_ITEM_MAPPINGS) {
    if (entry.pattern.test(rawText)) {
      let itemName = entry.label;
      if (!preserveScript || entry.label !== 'Rice') {
        // Preserve multi-word modifiers like "Vegetable Biryani", "Mutton Biryani", "Masala Dosa", "Winter Clothes"
        const exactMatch = rawText.match(entry.pattern);
        if (
          exactMatch?.[0] &&
          /[a-z]/i.test(exactMatch[0]) &&
          entry.label !== 'Cooked Meals' &&
          entry.label !== 'Dal & Curries'
        ) {
          itemName = titleCaseFoodName(exactMatch[0]);
        }
      }
      const isFreshlyPrepared =
        /\b(freshly\s+prepared|cooked|hot\s+meals?)\b/i.test(rawText);
      return {
        itemName,
        donorCategory: entry.donorCategory,
        foodCategory: isFreshlyPrepared ? 'COOKED_MEALS' : entry.foodCategory,
        isFood: entry.isFood,
        isCookedFood: entry.isCookedFood || isFreshlyPrepared,
      };
    }
  }
  return null;
}

function extractExplicitItemUpdate(message: string): string | null {
  const match = message.match(
    /(?:change|update|set|modify|switch|replace|make)\s+(?:only\s+)?(?:the\s+|its\s+)?(?:(?:donation|food)\s+)?(?:item(?:\s+name)?|food(?:\s+item)?(?:\s+name)?|name(?:\s+of\s+(?:the\s+)?(?:food|item))?)\s+(?:to|as|into|with)\s+([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s\-'&]{1,60}?)(?=\s*(?:,|\.|and\s+(?:quantity|address|available|prepared|category)|but\s+|$))/iu
  );
  if (match?.[1]) {
    const cleaned = match[1].trim();
    if (!/^(what|which|something|it|the)$/i.test(cleaned)) {
      return titleCaseFoodName(cleaned);
    }
  }
  return null;
}

const FOOD_CATEGORY_ALIASES: ReadonlyArray<{
  pattern: RegExp;
  value: 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';
}> = [
  {
    pattern: /^(cooked\s*meals?|cooked\s*food|cooked_meals|hot\s*meals?|prepared\s*meals?|meals?)$/i,
    value: 'COOKED_MEALS',
  },
  {
    pattern: /^(packed\s*food|packaged\s*food|packed_food|packed|packaged|dry\s*snacks?)$/i,
    value: 'PACKED_FOOD',
  },
  {
    pattern: /^(raw\s*ingredients?|raw\s*food|raw_ingredients|ingredients?|groceries|grains|raw)$/i,
    value: 'RAW_INGREDIENTS',
  },
];

const DONOR_CATEGORY_ALIASES: ReadonlyArray<{
  pattern: RegExp;
  value: string;
}> = [
  { pattern: /^(food|food\s*items?|cooked\s*meals?|meals?)$/i, value: 'FOOD' },
  { pattern: /^(clothing|clothes|clothing\s*&\s*blankets|blankets?)$/i, value: 'CLOTHING' },
  { pattern: /^(education|books?|stationery|books?\s*&\s*educational\s*materials?)$/i, value: 'EDUCATION' },
  { pattern: /^(hygiene|hygiene\s*essentials?)$/i, value: 'HYGIENE' },
  { pattern: /^(groceries|groceries\s*&\s*grains|grains|raw\s*ingredients?)$/i, value: 'GROCERIES' },
  { pattern: /^(medicine|medicines|medicines?\s*&\s*first\s*aid|first\s*aid)$/i, value: 'MEDICINE' },
  { pattern: /^(essentials|daily\s*essentials?)$/i, value: 'ESSENTIALS' },
  { pattern: /^(other|other\s*useful\s*resources?)$/i, value: 'OTHER' },
];

function extractExplicitCategoryUpdate(
  message: string,
  formDef: FormDefinition
): {
  matched: boolean;
  fieldId?: string;
  value?: string;
  error?: string;
  ambiguous?: boolean;
} {
  const catFieldDef = formDef.fields.find((f) =>
    ['foodCategory', 'directCategory', 'category'].includes(f.id)
  );
  if (!catFieldDef || !catFieldDef.options) {
    return { matched: false };
  }

  const explicitValMatch = message.match(
    /(?:change|update|set|modify|switch|make)\s+(?:the\s+|its\s+)?(?:(?:donation|food)\s+)?category\s+(?:to|as|into|with)\s+([\p{L}\p{N}][\p{L}\p{N}\s_\-&]{1,50}?)(?=\s*(?:,|\.|and\s+(?:quantity|item|address|available|prepared)|$))/iu
  );

  if (explicitValMatch?.[1]) {
    const rawCat = explicitValMatch[1].trim();
    if (/^(what|which|something|it|the|another|different)$/i.test(rawCat)) {
      return {
        matched: true,
        fieldId: catFieldDef.id,
        ambiguous: true,
      };
    }

    const upperEnum = rawCat.toUpperCase().replace(/\s+/g, '_');
    if (catFieldDef.options.includes(upperEnum)) {
      return { matched: true, fieldId: catFieldDef.id, value: upperEnum };
    }

    if (catFieldDef.id === 'foodCategory') {
      for (const alias of FOOD_CATEGORY_ALIASES) {
        if (alias.pattern.test(rawCat) && catFieldDef.options.includes(alias.value)) {
          return { matched: true, fieldId: 'foodCategory', value: alias.value };
        }
      }
    } else {
      for (const alias of DONOR_CATEGORY_ALIASES) {
        if (alias.pattern.test(rawCat) && catFieldDef.options.includes(alias.value)) {
          return { matched: true, fieldId: catFieldDef.id, value: alias.value };
        }
      }
    }

    return {
      matched: true,
      fieldId: catFieldDef.id,
      error: `Unsupported category "${rawCat}". Supported categories are: ${catFieldDef.options.join(', ')}.`,
    };
  }

  // Ambiguous category change without a target value (e.g. "Keep the item Biryani but change its category.")
  if (
    /\b(?:change|update|modify|switch|edit)\s+(?:the\s+|its\s+)?(?:(?:donation|food)\s+)?category\b/i.test(
      message
    )
  ) {
    return {
      matched: true,
      fieldId: catFieldDef.id,
      ambiguous: true,
    };
  }

  return { matched: false };
}

function detectUnsupportedOrAmbiguousUpdate(
  message: string,
  formDef: FormDefinition,
  language: ChatbotLanguage
): { kind: 'UNSUPPORTED' | 'AMBIGUOUS'; reply: string } | null {
  const lower = message.toLowerCase();

  // Protected / unsupported fields that the assistant must never modify
  const protectedMatch = lower.match(
    /\b(verification\s+status|approval\s+status|institution\s+verification|confirm\s+(?:the\s+)?receipt|complete\s+(?:the\s+)?donation|donor\s+id|user\s+role|rating|status)\b/i
  );
  if (
    protectedMatch &&
    /\b(change|update|modify|set|approve|mark)\b/i.test(lower)
  ) {
    const fieldName = protectedMatch[1];
    const reply =
      language === 'hi'
        ? `"${fieldName}" को चैटबॉट द्वारा बदला नहीं जा सकता। सुरक्षा और सत्यापन नियमों के कारण यह केवल स्वीकृत डैशबोर्ड कार्यप्रवाह से ही हो सकता है।`
        : language === 'te'
          ? `"${fieldName}" వివరాలను చాట్‌బాట్ ద్వారా మార్చడం సాధ్యం కాదు. భద్రతా నియమాల ప్రకారం ఇది సంబంధిత డ్యాష్‌బోर्ड ద్వారానే చేయాలి.`
          : `I cannot modify "${fieldName}" through the assistant. Only editable draft fields for ${formDef.title} can be updated here, and verification or status changes require the authorized workflow.`;
    return { kind: 'UNSUPPORTED', reply };
  }

  // Ambiguous category update without specifying target category (e.g. "Keep the item Biryani but change its category.")
  const explicitCat = extractExplicitCategoryUpdate(message, formDef);
  if (explicitCat.ambiguous) {
    const catFieldDef = formDef.fields.find((f) => f.id === explicitCat.fieldId);
    const optionsHint = catFieldDef?.options?.join(', ') ?? 'a supported category';
    const reply =
      language === 'hi'
        ? `आप किस श्रेणी (category) में बदलना चाहते हैं? उपलब्ध विकल्प: ${optionsHint}।`
        : language === 'te'
          ? `మీరు ఏ వర్గానికి (category) మార్చాలనుకుంటున్నారు? అందుబాటులో ఉన్నవి: ${optionsHint}.`
          : `Which category would you like to switch to? Supported options: ${optionsHint}.`;
    return { kind: 'AMBIGUOUS', reply };
  }

  // Ambiguous field updates missing the new value
  if (
    /^(?:change|update|modify|edit)\s+(?:the\s+)?(quantity|amount|(?:food\s+)?item(?:\s+name)?|(?:food\s+)?category|address|pickup\s+address|location|preparation\s+time|available\s+until|time)\s*[.?!]*$/i.test(
      message.trim()
    )
  ) {
    const targetMatch = message.match(
      /(quantity|amount|(?:food\s+)?item(?:\s+name)?|(?:food\s+)?category|address|pickup\s+address|location|preparation\s+time|available\s+until|time)/i
    );
    const fieldLabel = targetMatch?.[1] ?? 'value';
    const reply =
      language === 'hi'
        ? `आप ${fieldLabel} को किस मान पर बदलना चाहते हैं?`
        : language === 'te'
          ? `మీరు ${fieldLabel} విలువను దేనికి మార్చాలనుకుంటున్నారో చెప్పండి?`
          : `What would you like to update the ${fieldLabel.toLowerCase()} to?`;
    return { kind: 'AMBIGUOUS', reply };
  }

  return null;
}

function extractSafeProfileDefaults(
  formDef: FormDefinition,
  formValues?: Record<string, unknown>
): Record<string, unknown> {
  if (!formValues) return {};
  const safeKeys = new Set(['pickupAddress', 'pickupWindowLabel']);
  const extracted: Record<string, unknown> = {};
  for (const key of safeKeys) {
    const val = formValues[key];
    const fieldDef = formDef.fields.find((f) => f.id === key);
    if (
      fieldDef &&
      typeof val === 'string' &&
      val.trim().length >= (fieldDef.minLength ?? 1)
    ) {
      extracted[key] = val.trim();
    }
  }
  return extracted;
}

function stripInternalKeys(
  values: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (!k.startsWith('_')) {
      out[k] = v;
    }
  }
  return out;
}

function composeDonorDescription(values: Record<string, unknown>): string | null {
  const item =
    typeof values.directItemName === 'string' ? values.directItemName.trim() : '';
  const qty = values.directQuantity;
  const unit =
    typeof values.directUnit === 'string' ? values.directUnit.trim() : '';
  const addr =
    typeof values._pickupAddress === 'string' ? values._pickupAddress.trim() : '';
  const avail =
    typeof values._availableUntil === 'string'
      ? values._availableUntil.trim()
      : '';
  const prep =
    typeof values._preparedAt === 'string' ? values._preparedAt.trim() : '';

  if (!addr && !avail) {
    return typeof values.directDescription === 'string'
      ? values.directDescription
      : null;
  }

  const parts: string[] = [];
  if (item && qty) {
    parts.push(`${item} (${qty}${unit ? ` ${unit}` : ''})`);
  } else if (item) {
    parts.push(item);
  }
  if (prep) parts.push(`Prepared at: ${prep}`);
  if (avail) parts.push(`Available until: ${avail}`);
  if (addr) parts.push(`Pickup address: ${addr}`);
  const composed = parts.join(' — ').trim();
  return composed.length >= 10 ? composed : null;
}

function composeRestaurantDescription(
  values: Record<string, unknown>
): string | null {
  if (
    typeof values.description === 'string' &&
    values.description.trim().length >= 10
  ) {
    return values.description.trim();
  }
  const item =
    typeof values.itemName === 'string' ? values.itemName.trim() : '';
  const qty = values.quantity;
  const unit = typeof values.unit === 'string' ? values.unit.trim() : '';
  const prep =
    typeof values._preparedAtLabel === 'string'
      ? values._preparedAtLabel.trim()
      : '';
  if (!item) return null;
  const prefix = prep ? `Prepared at ${prep}: ${item}` : `Surplus ${item}`;
  const composed = qty
    ? `${prefix} (${qty} ${unit || 'Meals'}) ready for donation.`
    : `${prefix} ready for donation.`;
  return composed.length >= 10 ? composed : `${composed} Fresh food offer.`;
}

function extractEssentialDonationUpdates(params: {
  message: string;
  formDef: FormDefinition;
  currentValues: Record<string, unknown>;
  missingEssential: string[];
  isCollectingFollowUp: boolean;
  lastConfirmedField?: string | null;
  speechConfidence?: number;
  language?: ChatbotLanguage;
  now?: Date;
  timeZone?: string;
}): {
  fieldUpdates: ValidatedFieldUpdate[];
  virtualUpdates: Record<string, string | boolean>;
  validationErrors: Array<{ field: string; reason: string }>;
  ambiguousTimeTarget?: boolean;
  uncertainAddressCandidate?: string;
} {
  const {
    message,
    formDef,
    currentValues,
    missingEssential,
    isCollectingFollowUp,
    lastConfirmedField,
    speechConfidence,
    language = 'en',
    now = new Date(),
    timeZone = DEFAULT_CHATBOT_TIMEZONE,
  } = params;
  const fieldUpdates: ValidatedFieldUpdate[] = [];
  const virtualUpdates: Record<string, string | boolean> = {};
  const validationErrors: Array<{ field: string; reason: string }> = [];
  const contrastInfo = extractAffirmativeReplacementSegment(message);
  const messageForEntities = contrastInfo.hadContrast
    ? contrastInfo.textForExtraction
    : message;
  const lower = messageForEntities.toLowerCase();
  const fieldIds = new Set(formDef.fields.map((f) => f.id));

  const qtyField = fieldIds.has('directQuantity')
    ? 'directQuantity'
    : fieldIds.has('quantity')
      ? 'quantity'
      : fieldIds.has('quantityRequired')
        ? 'quantityRequired'
        : null;

  const unitField = fieldIds.has('directUnit')
    ? 'directUnit'
    : fieldIds.has('unit')
      ? 'unit'
      : null;

  // 1. Quantity & unit extraction (Arabic numerals, Telugu/Hindi/English number words, decimals & contrast-aware)
  const qtyExtracted = qtyField
    ? extractMultilingualQuantityAndUnit({
        message,
        allowBareNumber:
          Boolean(isCollectingFollowUp && missingEssential.includes(qtyField)),
      })
    : null;

  if (qtyField && qtyExtracted) {
    let resolvedQty = qtyExtracted.quantity;
    const rawUnit = qtyExtracted.rawUnit ?? '';

    if (rawUnit) {
      let mappedUnit: string | null = null;
      if (/^(grams?|gms?|gm|g|ग्राम|గ్రాము)/.test(rawUnit)) {
        const kgConverted = Math.round((resolvedQty / 1000) * 100) / 100;
        resolvedQty = kgConverted;
        mappedUnit = formDef.formId === 'restaurant_food_offer' ? 'Kg' : 'kg';
        if (formDef.formId === 'restaurant_food_offer' && resolvedQty > 0 && resolvedQty < 1) {
          validationErrors.push({
            field: qtyField,
            reason:
              language === 'te'
                ? 'కనీస పరిమాణం 1 కేజీ (1000 గ్రాములు) ఉండాలి. దయచేసి కనీసం 1 కేజీ తెలియజేయండి.'
                : language === 'hi'
                  ? 'न्यूनतम मात्रा 1 किलोग्राम (1000 ग्राम) होनी चाहिए। कृपया कम से कम 1 किलो बताएं।'
                  : 'Minimum quantity in Kg is 1 Kg (1000 grams). Please share at least 1 Kg.',
          });
        }
      } else if (/^(kg|kgs|kilograms?|kilo|किलो|किलोग्राम|किग्रा|కిలో|కేజీ|కేజి)/.test(rawUnit)) {
        mappedUnit = formDef.formId === 'restaurant_food_offer' ? 'Kg' : 'kg';
      } else if (/^(litres?|liters?|l|लीटर|లీటర్)/.test(rawUnit)) {
        mappedUnit = 'litres';
      } else if (/^(packets?|packs?|boxes?|पैकेट|ప్యాకెట్)/.test(rawUnit)) {
        mappedUnit = formDef.formId === 'restaurant_food_offer' ? 'Packs' : 'packets';
      } else if (/^(meals?|plates?|servings?|portions?|प्लेट|थाली|మీల్స్|ప్లేట్|భోజన)/.test(rawUnit)) {
        mappedUnit = formDef.formId === 'restaurant_food_offer' ? 'Meals' : 'meals';
        if (/^(plates?|प्लेट|ప్లేట్)/.test(rawUnit)) {
          virtualUpdates._requestedUnitLabel = 'plates';
        }
      } else if (/^(pieces?|pcs)/.test(rawUnit)) {
        mappedUnit = 'pieces';
      } else if (/^sets?/.test(rawUnit)) {
        mappedUnit = 'sets';
      } else if (/^kits?/.test(rawUnit)) {
        mappedUnit = 'kits';
      } else if (/^units?/.test(rawUnit)) {
        mappedUnit = 'units';
      }

      if (mappedUnit && resolvedQty > 0) {
        // Respect unit enum validation if form defines discrete unit options
        const unitFieldDef = unitField
          ? formDef.fields.find((f) => f.id === unitField)
          : undefined;
        if (
          unitField &&
          unitFieldDef?.options &&
          !unitFieldDef.options.includes(mappedUnit)
        ) {
          const allowedList = unitFieldDef.options.join(', ');
          validationErrors.push({
            field: unitField,
            reason:
              language === 'te'
                ? `"${mappedUnit}" యూనిట్ ఈ ఫారమ్‌కు అనుకూలం కాదు. అందుబాటులో ఉన్నవి: ${allowedList}.`
                : language === 'hi'
                  ? `"${mappedUnit}" इकाई इस फ़ॉर्म के लिए समर्थित नहीं है। समर्थित इकाइयाँ: ${allowedList}।`
                  : `Unit "${mappedUnit}" is not supported for ${formDef.title}. Supported units: ${allowedList}.`,
          });
        } else if (unitField) {
          fieldUpdates.push({ field: unitField, value: mappedUnit });
        }
      }
    }

    if (
      Number.isFinite(resolvedQty) &&
      !validationErrors.some((e) => e.field === qtyField)
    ) {
      fieldUpdates.push({ field: qtyField, value: resolvedQty });
    }
  }

  // 2. Explicit category update + Item & category extraction
  const itemField = fieldIds.has('directItemName')
    ? 'directItemName'
    : fieldIds.has('itemName')
      ? 'itemName'
      : null;
  const catField = fieldIds.has('directCategory')
    ? 'directCategory'
    : fieldIds.has('foodCategory')
      ? 'foodCategory'
      : fieldIds.has('category')
        ? 'category'
        : null;

  const explicitCategory = extractExplicitCategoryUpdate(message, formDef);
  if (explicitCategory.error && explicitCategory.fieldId) {
    validationErrors.push({
      field: explicitCategory.fieldId,
      reason: explicitCategory.error,
    });
  } else if (explicitCategory.value && explicitCategory.fieldId) {
    fieldUpdates.push({
      field: explicitCategory.fieldId,
      value: explicitCategory.value,
    });
    if (explicitCategory.value === 'COOKED_MEALS') {
      virtualUpdates._isFood = true;
      virtualUpdates._isCookedFood = true;
    } else if (
      explicitCategory.value === 'PACKED_FOOD' ||
      explicitCategory.value === 'RAW_INGREDIENTS'
    ) {
      virtualUpdates._isFood = true;
      virtualUpdates._isCookedFood = false;
    }
  }

  if (itemField) {
    const explicitNewItem = extractExplicitItemUpdate(messageForEntities);
    const freeformItem = !explicitNewItem
      ? extractFreeformItemAfterQuantity(messageForEntities) ??
        (qtyExtracted?.afterUnitText
          ? inferItemMetadata(qtyExtracted.afterUnitText)?.itemName ?? null
          : null)
      : null;
    const candidateItemText = explicitNewItem ?? freeformItem;
    const inferred = inferItemMetadata(candidateItemText ?? messageForEntities);

    if (explicitNewItem) {
      // Explicit item name ALWAYS wins over category labels (never replace "Biryani" with "Cooked Meals")
      fieldUpdates.push({ field: itemField, value: explicitNewItem });
      const meta = inferred ?? classifyFoodCategoryIndependently(explicitNewItem);
      virtualUpdates._isFood = meta.isFood;
      virtualUpdates._isCookedFood = meta.isCookedFood;
      if (!explicitCategory.matched && catField && !currentValues[catField]) {
        if (catField === 'directCategory') {
          fieldUpdates.push({
            field: 'directCategory',
            value: meta.donorCategory,
          });
        } else if (catField === 'foodCategory' && meta.foodCategory) {
          fieldUpdates.push({
            field: 'foodCategory',
            value: meta.foodCategory,
          });
        }
      }
    } else if (
      freeformItem &&
      !explicitCategory.matched &&
      (!isCollectingFollowUp ||
        !currentValues[itemField] ||
        missingEssential[0] === itemField)
    ) {
      // Free-form item after quantity/unit (e.g. "10 kg Biryani", "5 kg Chicken Biryani", "20 plates of Idli")
      // Preserve actual food name; classify category independently
      const hasIndicScript = /[\u0900-\u097F\u0C00-\u0C7F]/.test(freeformItem);
      const resolvedName =
        inferred &&
        (hasIndicScript ||
          !inferred.isFood ||
          /rice|wheat|grocer/i.test(freeformItem))
          ? inferred.itemName
          : freeformItem;
      fieldUpdates.push({ field: itemField, value: resolvedName });
      const meta =
        inferred ??
        classifyFoodCategoryIndependently(`${freeformItem} ${message}`);
      virtualUpdates._isFood = meta.isFood;
      virtualUpdates._isCookedFood = meta.isCookedFood;
      if (catField === 'directCategory') {
        fieldUpdates.push({
          field: 'directCategory',
          value: meta.donorCategory,
        });
      } else if (catField === 'foodCategory' && meta.foodCategory) {
        fieldUpdates.push({
          field: 'foodCategory',
          value: meta.foodCategory,
        });
      }
      if (
        !qtyExtracted?.rawUnit &&
        unitField &&
        !currentValues[unitField] &&
        !meta.isFood &&
        meta.donorCategory !== 'GROCERIES'
      ) {
        fieldUpdates.push({ field: unitField, value: 'pieces' });
      }
    } else if (inferred && !explicitCategory.matched) {
      fieldUpdates.push({ field: itemField, value: inferred.itemName });
      virtualUpdates._isFood = inferred.isFood;
      virtualUpdates._isCookedFood = inferred.isCookedFood;
      if (catField === 'directCategory') {
        fieldUpdates.push({
          field: 'directCategory',
          value: inferred.donorCategory,
        });
      } else if (catField === 'foodCategory' && inferred.foodCategory) {
        fieldUpdates.push({
          field: 'foodCategory',
          value: inferred.foodCategory,
        });
      }
      if (
        !qtyExtracted?.rawUnit &&
        unitField &&
        !currentValues[unitField] &&
        !inferred.isFood &&
        inferred.donorCategory !== 'GROCERIES'
      ) {
        fieldUpdates.push({ field: unitField, value: 'pieces' });
      }
    }
  }

  // 3. Delivery method (optional override when explicitly stated)
  if (formDef.formId === 'donor_direct_offer') {
    if (
      /\b(i will deliver|deliver it|deliver by donor|drop off|myself)\b/i.test(
        lower
      )
    ) {
      fieldUpdates.push({ field: 'directMethod', value: 'DELIVER_BY_DONOR' });
    } else if (
      /\b(pick\s*up|pickup by institution|institution pickup)\b/i.test(lower)
    ) {
      fieldUpdates.push({
        field: 'directMethod',
        value: 'PICKUP_BY_INSTITUTION',
      });
    }
  }

  // 4 & 5. Timezone-aware deterministic extraction for preparedAt & availableUntil
  const looksLikeCorrectionToPrep =
    isExplicitCorrectionOrContrast(message) &&
    !/\b(available|expiry|until|till)\b|उपलब्ध|समाप्ति|तक|అందుబాటులో|వరకు/i.test(
      message
    ) &&
    (lastConfirmedField === 'preparedAt' ||
      Boolean(currentValues.preparedAt || currentValues._preparedAt) ||
      /\b(it\s+was|correct\s+time)\b|సమయం|తయారు|हुआ\s*था|बजे/i.test(message));
  const awaitingField =
    looksLikeCorrectionToPrep
      ? formDef.formId === 'restaurant_food_offer'
        ? 'preparedAt'
        : '_preparedAt'
      : isCollectingFollowUp
        ? missingEssential[0] ?? null
        : null;
  const dtResult = extractDateTimeUpdates({
    message,
    now,
    timeZone,
    awaitingField,
    language,
    existingPreparedAt:
      typeof currentValues.preparedAt === 'string'
        ? currentValues.preparedAt
        : null,
    existingAvailableUntil:
      typeof currentValues.availableUntil === 'string'
        ? currentValues.availableUntil
        : null,
  });

  if (dtResult.ambiguousTarget && (fieldIds.has('preparedAt') || fieldIds.has('availableUntil') || formDef.formId === 'donor_direct_offer')) {
    return {
      fieldUpdates,
      virtualUpdates,
      validationErrors,
      ambiguousTimeTarget: true,
    };
  }

  if (dtResult.preparedAtError) {
    validationErrors.push({
      field: formDef.formId === 'restaurant_food_offer' ? 'preparedAt' : '_preparedAt',
      reason: dtResult.preparedAtError,
    });
  } else if (dtResult.preparedAt) {
    if (formDef.formId === 'restaurant_food_offer') {
      fieldUpdates.push({ field: 'preparedAt', value: dtResult.preparedAt.isoLocal });
      virtualUpdates._preparedAtLabel = dtResult.preparedAt.label;
    } else {
      virtualUpdates._preparedAt = dtResult.preparedAt.label;
      virtualUpdates._isFood = true;
      virtualUpdates._isCookedFood = true;
    }
  }

  if (dtResult.availableUntilError) {
    validationErrors.push({
      field:
        formDef.formId === 'restaurant_food_offer'
          ? 'availableUntil'
          : '_availableUntil',
      reason: dtResult.availableUntilError,
    });
  } else if (dtResult.availableUntil) {
    if (formDef.formId === 'restaurant_food_offer') {
      fieldUpdates.push({
        field: 'availableUntil',
        value: dtResult.availableUntil.isoLocal,
      });
      virtualUpdates._availableUntilLabel = dtResult.availableUntil.label;
    } else {
      virtualUpdates._availableUntil = dtResult.availableUntil.label;
    }
  }

  const consumedByDateTime = Boolean(
    dtResult.preparedAt ||
      dtResult.availableUntil ||
      dtResult.preparedAtError ||
      dtResult.availableUntilError
  );
  const messageForAvail = consumedByDateTime ? dtResult.strippedMessage : message;

  // 6. Address
  const awaitingAddr =
    isCollectingFollowUp &&
    fieldUpdates.length === 0 &&
    !contrastInfo.hadContrast &&
    (missingEssential[0] === '_pickupAddress' ||
      missingEssential[0] === 'pickupAddress');
  const addrCandidate = extractAddressCandidate(
    messageForAvail,
    awaitingAddr,
    speechConfidence
  );
  if (
    addrCandidate?.uncertain &&
    fieldUpdates.length === 0 &&
    Object.keys(virtualUpdates).length === 0
  ) {
    return {
      fieldUpdates,
      virtualUpdates,
      validationErrors,
      uncertainAddressCandidate: addrCandidate.address,
    };
  }
  if (addrCandidate?.address) {
    if (formDef.formId === 'restaurant_food_offer') {
      fieldUpdates.push({ field: 'pickupAddress', value: addrCandidate.address });
    } else {
      virtualUpdates._pickupAddress = addrCandidate.address;
    }
  }

  // 7. Required-by / occasion dates (supports ISO, DD/MM/YYYY, Month names, today/tomorrow)
  if (fieldIds.has('requiredByDate') || fieldIds.has('occasionDate')) {
    const resolvedDate = extractCalendarDateOnly({ message, now, timeZone });
    if (resolvedDate) {
      if (fieldIds.has('requiredByDate')) {
        fieldUpdates.push({ field: 'requiredByDate', value: resolvedDate });
      } else if (fieldIds.has('occasionDate')) {
        fieldUpdates.push({ field: 'occasionDate', value: resolvedDate });
      }
    }
  }

  // 8. Institution request & Celebrate with Purpose additional fields
  if (formDef.formId === 'institution_create_need') {
    if (/\b(low)\b/i.test(lower)) {
      fieldUpdates.push({ field: 'urgency', value: 'LOW' });
    } else if (/\b(high|urgent|critical|emergency)\b/i.test(lower)) {
      fieldUpdates.push({ field: 'urgency', value: 'HIGH' });
    } else if (/\b(medium|normal|moderate)\b/i.test(lower)) {
      fieldUpdates.push({ field: 'urgency', value: 'MEDIUM' });
    }

    if (
      isCollectingFollowUp &&
      missingEssential[0] === 'title' &&
      message.trim().length >= 3 &&
      !/\b(change|update|cancel|go\s+to|take\s+me)\b/i.test(lower)
    ) {
      fieldUpdates.push({ field: 'title', value: message.trim().slice(0, 140) });
    } else if (
      isCollectingFollowUp &&
      missingEssential[0] === 'description' &&
      message.trim().length >= 10 &&
      !/\b(change|update|cancel|go\s+to|take\s+me)\b/i.test(lower)
    ) {
      fieldUpdates.push({
        field: 'description',
        value: message.trim().slice(0, 1500),
      });
    } else if (
      isCollectingFollowUp &&
      missingEssential[0] === 'itemName' &&
      !fieldUpdates.some((u) => u.field === 'itemName') &&
      message.trim().length >= 2 &&
      !/\b(change|update|cancel|go\s+to|take\s+me)\b/i.test(lower)
    ) {
      fieldUpdates.push({
        field: 'itemName',
        value: titleCaseFoodName(message.trim().slice(0, 120)),
      });
    }
  } else if (formDef.formId === 'donor_celebrate_occasion') {
    if (/\bbirthday\b|जन्मदिन|పుట్టినరోజు/i.test(lower)) {
      fieldUpdates.push({ field: 'occasionCategory', value: 'BIRTHDAY' });
    } else if (/\banniversary\b/i.test(lower)) {
      fieldUpdates.push({ field: 'occasionCategory', value: 'ANNIVERSARY' });
    } else if (/\bfestival\b/i.test(lower)) {
      fieldUpdates.push({ field: 'occasionCategory', value: 'FESTIVAL' });
    } else if (/\bremembrance|memorial\b/i.test(lower)) {
      fieldUpdates.push({ field: 'occasionCategory', value: 'REMEMBRANCE' });
    } else if (/\bspecial\s+event\b/i.test(lower)) {
      fieldUpdates.push({ field: 'occasionCategory', value: 'SPECIAL_EVENT' });
    }

    if (
      isCollectingFollowUp &&
      missingEssential[0] === 'title' &&
      message.trim().length >= 3
    ) {
      fieldUpdates.push({ field: 'title', value: message.trim().slice(0, 140) });
    } else if (
      isCollectingFollowUp &&
      missingEssential[0] === 'description' &&
      message.trim().length >= 10
    ) {
      fieldUpdates.push({
        field: 'description',
        value: message.trim().slice(0, 1000),
      });
    }
  } else if (
    isCollectingFollowUp &&
    (missingEssential[0] === 'itemName' || missingEssential[0] === 'directItemName') &&
    !fieldUpdates.some((u) => u.field === 'itemName' || u.field === 'directItemName') &&
    message.trim().length >= 2 &&
    !/\d+\s*(am|pm)|today|tomorrow|cancel|go\s+to|take\s+me|change\s+/i.test(lower)
  ) {
    const cleanItem = titleCaseFoodName(message.trim().replace(/[.,!]+$/, ''));
    const meta = classifyFoodCategoryIndependently(cleanItem);
    const targetItemField = fieldIds.has('directItemName')
      ? 'directItemName'
      : 'itemName';
    fieldUpdates.push({ field: targetItemField, value: cleanItem });
    virtualUpdates._isFood = meta.isFood;
    virtualUpdates._isCookedFood = meta.isCookedFood;
    if (catField === 'foodCategory' && meta.foodCategory) {
      fieldUpdates.push({ field: 'foodCategory', value: meta.foodCategory });
    } else if (catField === 'directCategory') {
      fieldUpdates.push({ field: 'directCategory', value: meta.donorCategory });
    }
  }

  return { fieldUpdates, virtualUpdates, validationErrors };
}

function getMissingEssentialFields(
  formDef: FormDefinition,
  values: Record<string, unknown>,
  now = new Date(),
  timeZone = DEFAULT_CHATBOT_TIMEZONE
): string[] {
  if (formDef.formId === 'donor_direct_offer') {
    const missing: string[] = [];
    if (!values.directItemName || String(values.directItemName).trim().length < 2) {
      missing.push('directItemName');
    }
    const qty = Number(values.directQuantity);
    if (!Number.isInteger(qty) || qty < 1) {
      missing.push('directQuantity');
    }

    const isCookedFood = values._isCookedFood === true;
    if (isCookedFood && (!values._preparedAt || String(values._preparedAt).trim().length < 2)) {
      missing.push('_preparedAt');
    }

    const hasManualDesc =
      typeof values.directDescription === 'string' &&
      values.directDescription.trim().length >= 10 &&
      !values._pickupAddress &&
      !values._availableUntil;

    if (!hasManualDesc) {
      if (!values._pickupAddress || String(values._pickupAddress).trim().length < 3) {
        missing.push('_pickupAddress');
      }
      if (isCookedFood && (!values._availableUntil || String(values._availableUntil).trim().length < 2)) {
        missing.push('_availableUntil');
      }
    }
    return missing;
  }

  if (formDef.formId === 'restaurant_food_offer') {
    const missing: string[] = [];
    if (!values.itemName || String(values.itemName).trim().length < 2) {
      missing.push('itemName');
    }
    const qty = Number(values.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      missing.push('quantity');
    }
    if (
      (values.foodCategory === 'COOKED_MEALS' || values._isCookedFood === true) &&
      (!values.preparedAt || String(values.preparedAt).trim().length < 8)
    ) {
      missing.push('preparedAt');
    }
    if (!values.availableUntil || String(values.availableUntil).trim().length < 8) {
      missing.push('availableUntil');
    }
    if (!values.pickupAddress || String(values.pickupAddress).trim().length < 5) {
      missing.push('pickupAddress');
    }
    return missing;
  }

  if (formDef.formId === 'institution_create_need') {
    const orderedIds = [
      'itemName',
      'quantityRequired',
      'category',
      'urgency',
      'requiredByDate',
      'title',
      'description',
    ];
    const computed = new Set(
      computeMissingRequiredFields(formDef, values, now, timeZone)
    );
    const orderedMissing = orderedIds.filter((id) => computed.has(id));
    for (const id of computed) {
      if (!orderedMissing.includes(id)) orderedMissing.push(id);
    }
    return orderedMissing;
  }

  return computeMissingRequiredFields(formDef, values, now, timeZone);
}

function buildUserFacingSummary(
  formDef: FormDefinition,
  values: Record<string, unknown>
): DraftSummaryItem[] {
  if (formDef.formId === 'donor_direct_offer') {
    const items: DraftSummaryItem[] = [];
    if (values.directItemName) {
      items.push({
        field: 'directItemName',
        label: 'Item',
        value: String(values.directItemName),
      });
    }
    if (values.directQuantity) {
      items.push({
        field: 'directQuantity',
        label: 'Quantity',
        value: `${values.directQuantity}${values.directUnit ? ` ${values.directUnit}` : ''}`,
      });
    }
    if (values._preparedAt) {
      items.push({
        field: '_preparedAt',
        label: 'Prepared at',
        value: String(values._preparedAt),
      });
    }
    if (values._availableUntil) {
      items.push({
        field: '_availableUntil',
        label: 'Available until',
        value: String(values._availableUntil),
      });
    }
    if (values._pickupAddress) {
      items.push({
        field: '_pickupAddress',
        label: 'Pickup address',
        value: String(values._pickupAddress),
      });
    } else if (values.directDescription) {
      items.push({
        field: 'directDescription',
        label: 'Details',
        value: String(values.directDescription),
      });
    }
    return items;
  }

  if (formDef.formId === 'restaurant_food_offer') {
    const items: DraftSummaryItem[] = [];
    if (values.itemName) {
      items.push({ field: 'itemName', label: 'Item', value: String(values.itemName) });
    }
    if (values.quantity) {
      items.push({
        field: 'quantity',
        label: 'Quantity',
        value: `${values.quantity} ${values.unit ?? 'Meals'}`,
      });
    }
    if (values._preparedAtLabel || values.preparedAt) {
      items.push({
        field: 'preparedAt',
        label: 'Prepared at',
        value: String(values._preparedAtLabel ?? values.preparedAt),
      });
    }
    if (values._availableUntilLabel || values.availableUntil) {
      items.push({
        field: 'availableUntil',
        label: 'Available until',
        value: String(values._availableUntilLabel ?? values.availableUntil),
      });
    }
    if (values.pickupAddress) {
      items.push({
        field: 'pickupAddress',
        label: 'Pickup address',
        value: String(values.pickupAddress),
      });
    }
    return items;
  }

  return buildDraftSummaryItems(formDef, stripInternalKeys(values));
}

function getSingleFieldPromptQuestion(
  formDef: FormDefinition,
  fieldId: string,
  language: ChatbotLanguage,
  knownItem?: string
): string {
  const itemRef = knownItem || 'this item';
  if (language === 'en') {
    switch (fieldId) {
      case 'itemName':
        return formDef.formId === 'restaurant_food_offer'
          ? 'What food item would you like to donate?'
          : 'What item do you need?';
      case 'directItemName':
        return 'What item would you like to donate?';
      case 'quantity':
        return `How much ${itemRef} is available? (e.g., 10 kg or 20 Meals)`;
      case 'directQuantity':
        return `How much ${itemRef} would you like to donate? (e.g., 5 kg or 10 pieces)`;
      case 'quantityRequired':
        return `How much quantity of ${itemRef} is required? (e.g., 25 kg)`;
      case 'preparedAt':
      case '_preparedAt':
        return 'When was it prepared? (e.g., today at 6 AM)';
      case 'availableUntil':
      case '_availableUntil':
        return 'Until when will it be available for pickup? (e.g., today at 6 PM or tomorrow at 8 PM)';
      case 'pickupAddress':
      case '_pickupAddress':
        return 'What is the pickup address?';
      case 'category':
        return 'What category does this need belong to (FOOD, GROCERIES, CLOTHING, EDUCATION, HYGIENE, MEDICINE, or ESSENTIALS)?';
      case 'urgency':
        return 'What urgency level should I set (LOW, MEDIUM, or HIGH)?';
      case 'requiredByDate':
        return 'What is the required-by date? (e.g., tomorrow or 2026-12-20)';
      case 'occasionCategory':
        return 'What occasion are you celebrating (Birthday, Anniversary, Festival, Special Event, or Remembrance)?';
      case 'occasionDate':
        return 'What date is the celebration? (e.g., tomorrow or 2026-12-25)';
      case 'title':
        return formDef.formId === 'donor_celebrate_occasion'
          ? 'What title would you like for your celebration plan?'
          : 'What short title would you like for this request?';
      case 'description':
        return 'Please share a brief description (at least 10 characters).';
      default: {
        const label =
          ESSENTIAL_FIELD_LABELS[fieldId]?.en ??
          formDef.fields.find((f) => f.id === fieldId)?.label ??
          fieldId;
        return `Could you please share the ${label}?`;
      }
    }
  }

  if (language === 'hi') {
    switch (fieldId) {
      case 'itemName':
        return formDef.formId === 'restaurant_food_offer'
          ? 'आप कौन-सा भोजन दान करना चाहते हैं?'
          : 'आपको किस वस्तु की आवश्यकता है?';
      case 'directItemName':
        return 'आप कौन-सी वस्तु दान करना चाहते हैं?';
      case 'quantity':
      case 'directQuantity':
        return 'कितनी मात्रा उपलब्ध है? (जैसे: 10 किलो या 20 प्लेट)';
      case 'quantityRequired':
        return 'कितनी मात्रा आवश्यक है? (जैसे: 25 किलो)';
      case 'preparedAt':
      case '_preparedAt':
        return 'यह कब तैयार किया गया था? (जैसे: आज सुबह 7 बजे)';
      case 'availableUntil':
      case '_availableUntil':
        return 'यह कब तक उपलब्ध रहेगा? (जैसे: आज शाम 6 बजे तक)';
      case 'pickupAddress':
      case '_pickupAddress':
        return 'पिकअप का पता क्या है?';
      default: {
        const label =
          ESSENTIAL_FIELD_LABELS[fieldId]?.hi ??
          formDef.fields.find((f) => f.id === fieldId)?.label ??
          fieldId;
        return `कृपया ${label} बताएं।`;
      }
    }
  }

  switch (fieldId) {
    case 'itemName':
      return formDef.formId === 'restaurant_food_offer'
        ? 'మీరు ఏ ఆహారాన్ని దానం చేయాలనుకుంటున్నారు?'
        : 'మీకు ఏ వస్తువు అవసరం?';
    case 'directItemName':
      return 'మీరు ఏ వస్తువును దానం చేయాలనుకుంటున్నారు?';
    case 'quantity':
    case 'directQuantity':
      return 'ఎంత పరిమాణంలో ఉంది? (ఉదా: 10 కేజీలు లేదా 20 ప్లేట్లు)';
    case 'quantityRequired':
      return 'ఎంత పరిమాణం అవసరం? (ఉదా: 25 కేజీలు)';
    case 'preparedAt':
    case '_preparedAt':
      return 'ఎప్పుడు తయారు చేశారు? (ఉదా: ఈరోజు ఉదయం 7 గంటలకు)';
    case 'availableUntil':
    case '_availableUntil':
      return 'ఎప్పటి వరకు అందుబాటులో ఉంటుంది? (ఉదా: ఈరోజు సాయంత్రం 6 గంటల వరకు)';
    case 'pickupAddress':
    case '_pickupAddress':
      return 'పికప్ చిరునామా ఏమిటి?';
    default: {
      const label =
        ESSENTIAL_FIELD_LABELS[fieldId]?.te ??
        formDef.fields.find((f) => f.id === fieldId)?.label ??
        fieldId;
      return `దయచేసి ${label} తెలియజేయండి.`;
    }
  }
}

function formatMissingFieldsQuestion(
  formDef: FormDefinition,
  missingFields: string[],
  language: ChatbotLanguage,
  knownItem?: string,
  knownQty?: string,
  updateAck?: string
): string {
  const nextField = missingFields[0];
  const question = nextField
    ? getSingleFieldPromptQuestion(formDef, nextField, language, knownItem)
    : language === 'hi'
      ? 'कृपया बाकी आवश्यक जानकारी बताएं।'
      : language === 'te'
        ? 'దయచేసి మిగిలిన వివరాలను తెలియజేయండి.'
        : 'Could you please share the next detail?';

  if (language === 'hi') {
    const ack = updateAck
      ? `${updateAck} `
      : knownItem && knownQty
        ? `मैंने ${knownQty} ${knownItem} नोट कर लिया है। `
        : knownItem
          ? `मैंने ${knownItem} नोट कर लिया है। `
          : '';
    return `${ack}${question}`;
  }
  if (language === 'te') {
    const ack = updateAck
      ? `${updateAck} `
      : knownItem && knownQty
        ? `${knownQty} ${knownItem} వివరాలు నమోదు చేశాను. `
        : knownItem
          ? `${knownItem} వివరాలు నమోదు చేశాను. `
          : '';
    return `${ack}${question}`;
  }
  const ack = updateAck
    ? `${updateAck} `
    : knownItem && knownQty
      ? `Got it — ${knownQty} of ${knownItem}. `
      : knownItem
        ? `Got it — ${knownItem}. `
        : '';
  return `${ack}${question}`;
}

function formatSummaryMessage(
  formDef: FormDefinition,
  summaryItems: DraftSummaryItem[],
  language: ChatbotLanguage,
  prefixNote?: string
): string {
  const lines = summaryItems.map((it) => `${it.label}: ${it.value}`).join('\n');
  const header = prefixNote
    ? `${prefixNote} ${CONFIRM_PROMPT_MESSAGES[language]}`
    : CONFIRM_PROMPT_MESSAGES[language];
  return `${header}\n\n${formDef.title}\n${lines}`;
}

function formatCompactFormSchema(form: FormDefinition): string {
  const fieldsText = form.fields
    .map((f) => {
      const req = f.required ? 'REQ' : 'OPT';
      const opts = f.options ? ` [${f.options.join('|')}]` : '';
      return `${f.id}(${f.type},${req}${opts})`;
    })
    .join('; ');
  return `Form "${form.formId}" (route ${form.route}): ${fieldsText}`;
}

function buildCompactSystemInstruction(params: {
  role: UserRole;
  targetLanguage: ChatbotLanguage;
  intentCategory: IntentCategory;
  draftSession: DraftSessionState;
  mode: DraftMode;
  targetFormDef: FormDefinition | null;
  recognisedGuidance?: {
    itemName?: string;
    quantity?: number;
    unit?: string;
    isCookedFood?: boolean;
  };
  context?: PostChatbotMessageInput['context'];
}): string {
  const {
    role,
    targetLanguage,
    intentCategory,
    draftSession,
    mode,
    targetFormDef,
    recognisedGuidance,
    context,
  } = params;

  const isGeneralOrGuidance =
    intentCategory === 'GENERAL_QUERY' ||
    intentCategory === 'DONATION_GUIDANCE' ||
    intentCategory === 'FORM_SUBMISSION_GUIDANCE';

  if (isGeneralOrGuidance) {
    const allowedRoutes = getAllowedRoutesForRole(role);
    const guidanceHints = recognisedGuidance?.itemName
      ? `Recognised item: ${recognisedGuidance.itemName}${recognisedGuidance.quantity ? ` (${recognisedGuidance.quantity} ${recognisedGuidance.unit ?? ''})` : ''}. Cooked food: ${recognisedGuidance.isCookedFood ? 'YES (must mention food eligibility, freshness/preparation time, and safety/packaging checks)' : 'NO'}.`
      : '';

    return [
      'You are HRIDAYA AI Assistant for HRIDAYA — A Little From You, a needs-driven donation and resource coordination platform (NOT an HR software company, recruitment tool, or philosophical concept).',
      `Role: ${role}. ${ROLE_BRIEF_CONTEXT[role] ?? ''}`,
      `Intent: ${intentCategory}. Target language: ${targetLanguage} (${LANGUAGE_LABELS[targetLanguage]}).`,
      [
        'HRIDAYA platform facts:',
        '- Connects Individual Donors, Apartment/Community Groups, and Restaurants/Hotels with Verified Orphanages and Verified Old-Age Homes, overseen by Administrators and Field Verification Officers.',
        '- Supports institution physical verification (unverified institutions cannot publish public needs), institutional needs & multi-donor fulfilment, restaurant surplus-food offers with mandatory food eligibility & safety checks (preparation time, availability/expiry window, packaging) before matching, explainable smart matching, donation pickup/delivery & receipt tracking, community clothing drives, Celebrate with Purpose, and institution Share Impact / utilisation evidence.',
      ].join('\n'),
      allowedRoutes.length > 0
        ? `Allowed navigation routes for this role: ${allowedRoutes.join(', ')}.`
        : 'Allowed navigation routes for this role: NONE.',
      guidanceHints,
      '',
      'Rules:',
      `1. Write "message" ONLY in ${LANGUAGE_LABELS[targetLanguage]} and output "language":"${targetLanguage}".`,
      '2. Answer using ONLY confirmed HRIDAYA facts above. Keep replies concise (2-4 sentences). NEVER invent partner/institution names, metrics, donations, or statuses, NEVER claim a submission/receipt occurred without backend confirmation, and NEVER claim HRIDAYA independently verified user/institution-uploaded photos or impact reports.',
      intentCategory === 'DONATION_GUIDANCE'
        ? '3. Explain how they can donate on HRIDAYA (including food eligibility and safety checks if cooked food), and offer to open the donation form if they want—WITHOUT asking for address or form fields yet.'
        : '3. Do NOT ask donation form questions or force form collection.',
      '4. Only set "action":"NAVIGATE" and "route" to an exact route from the allowed list if the user explicitly asks to go to/open that destination; otherwise set "action":"ANSWER" and "route":null. Never invent routes or claim a submission was completed. Never include <think> or internal reasoning.',
      '',
      'Return ONLY valid JSON:',
      `{"message":"<reply in ${LANGUAGE_LABELS[targetLanguage]}>","language":"${targetLanguage}","intent":"${intentCategory.toLowerCase()}","action":"ANSWER|NAVIGATE","route":"<exact allowed route or null>"}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const collectedValues = draftSession.collectedValues ?? {};
  const missingNow = targetFormDef
    ? getMissingEssentialFields(targetFormDef, collectedValues)
    : [];

  return [
    'You are HRIDAYA AI Assistant for HRIDAYA — A Little From You (a needs-driven donation & resource coordination platform, never an HR company).',
    `Role: ${role}. ${ROLE_BRIEF_CONTEXT[role] ?? ''}`,
    `Intent: ${intentCategory}. Target language: ${targetLanguage} (${LANGUAGE_LABELS[targetLanguage]}). Mode: ${mode}.`,
    `Current route: ${context?.currentRoute ?? '/'}`,
    targetFormDef ? formatCompactFormSchema(targetFormDef) : '',
    `Already collected: ${JSON.stringify(collectedValues)}`,
    targetFormDef
      ? `Missing essential fields: ${missingNow.length > 0 ? missingNow.join(', ') : 'NONE'}`
      : '',
    '',
    'Rules:',
    `1. Write "message" ONLY in ${LANGUAGE_LABELS[targetLanguage]} and output "language":"${targetLanguage}".`,
    '2. Extract ONLY fields explicitly stated by the user into fieldUpdates. Never guess critical values.',
    '3. Ask ONLY for missing essential fields (1-2 at a time). Never re-ask already collected fields.',
    '4. Keep reply warm and brief (1-2 sentences). Never claim a form was submitted or verified unless confirmed by backend state, and never output <think> or internal reasoning.',
    '',
    'Return ONLY valid JSON:',
    `{"message":"<reply in ${LANGUAGE_LABELS[targetLanguage]}>","language":"${targetLanguage}","intent":"${intentCategory.toLowerCase()}","mode":"${mode}","action":"COLLECT_FORM|NAVIGATE|ANSWER|UPDATE_FIELD|ASK_CLARIFICATION|CANCEL_ACTION|NONE","route":"<approved route or null>","formId":"<formId or null>","fieldUpdates":[{"field":"<id>","value":"<val>"}]}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function stripThinkingContent(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

function tryExtractPartialMessage(raw: string): string | null {
  const match = raw.match(/"(?:message|reply)"\s*:\s*"((?:\\.|[^"\\])*)"/);
  if (!match?.[1]) return null;
  try {
    const decoded = JSON.parse(`"${match[1]}"`) as string;
    const stripped = stripThinkingContent(decoded);
    return stripped || null;
  } catch {
    const stripped = stripThinkingContent(match[1]);
    return stripped || null;
  }
}

function buildSafeTextFallback(params: {
  text: string;
  targetLanguage: ChatbotLanguage;
  intentCategory: IntentCategory;
  provider: AIProviderName;
  draftSession: DraftSessionState;
  timings: ChatbotTimings;
}): ChatbotReplyData {
  const cleaned = stripThinkingContent(params.text);
  const safeText = (
    cleaned || FALLBACK_UNAVAILABLE_MESSAGES[params.targetLanguage]
  )
    .trim()
    .slice(0, 2000);
  const resolvedLang = detectLanguageFromText(safeText, params.targetLanguage);
  return {
    message: safeText,
    reply: safeText,
    language: resolvedLang,
    intent: params.intentCategory.toLowerCase(),
    intentCategory: params.intentCategory,
    mode: params.draftSession.mode,
    action: 'ANSWER',
    route: null,
    formId: params.draftSession.formId,
    fieldUpdates: [],
    missingFields: [],
    rejectedFields: [],
    populateConfirmed: false,
    draftSession: params.draftSession,
    draftSummary: [],
    provider: params.provider,
    timings: params.timings,
  };
}

function preparePartialTransferFields(
  formDef: FormDefinition,
  collectedValues: Record<string, unknown>,
  now = new Date(),
  timeZone = DEFAULT_CHATBOT_TIMEZONE,
  language: ChatbotLanguage = 'en'
): ValidatedFieldUpdate[] {
  const merged = stripInternalKeys(collectedValues);
  const rawUpdates = Object.entries(merged)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([field, value]) => ({
      field,
      value: value as string | number | boolean | null,
    }));

  if (rawUpdates.length === 0) return [];
  const validated = validateProposedFieldUpdates({
    formDef,
    updates: rawUpdates,
    allowOverwriteManual: true,
    now,
    timeZone,
    language,
  });
  return validated.accepted;
}

function prepareFormPopulationFields(
  formDef: FormDefinition,
  collectedValues: Record<string, unknown>,
  now = new Date(),
  timeZone = DEFAULT_CHATBOT_TIMEZONE,
  language: ChatbotLanguage = 'en'
): ValidatedFieldUpdate[] {
  const merged = stripInternalKeys(collectedValues);

  if (formDef.formId === 'donor_direct_offer') {
    const composedDesc = composeDonorDescription(collectedValues);
    if (composedDesc) {
      merged.directDescription = composedDesc;
    }
    if (!merged.directCategory) {
      merged.directCategory = 'FOOD';
    }
    if (!merged.directUnit) {
      merged.directUnit = 'units';
    }
  } else if (formDef.formId === 'restaurant_food_offer') {
    const composedDesc = composeRestaurantDescription(collectedValues);
    if (composedDesc) {
      merged.description = composedDesc;
    }
    if (!merged.foodCategory) {
      merged.foodCategory = 'COOKED_MEALS';
    }
    if (!merged.unit) {
      merged.unit = 'Meals';
    }
  }

  const rawUpdates = Object.entries(merged).map(([field, value]) => ({
    field,
    value: value as string | number | boolean | null,
  }));

  const validated = validateProposedFieldUpdates({
    formDef,
    updates: rawUpdates,
    allowOverwriteManual: true,
    now,
    timeZone,
    language,
  });

  return validated.accepted;
}

function getAutoInitIntro(
  formDef: FormDefinition,
  language: ChatbotLanguage,
  isResuming: boolean
): string {
  if (language === 'hi') {
    return isResuming
      ? `आपका ${formDef.title} ड्राफ़्ट सहेजा हुआ है। `
      : `आइए आपका ${formDef.title} भरते हैं। `;
  }
  if (language === 'te') {
    return isResuming
      ? `మీ ${formDef.title} డ్రాఫ్ట్ సేవ్ చేయబడింది. `
      : `మీ ${formDef.title} ను కలిసి నింపుదాం. `;
  }
  if (isResuming) {
    return `Welcome back! I've preserved your saved progress on the ${formDef.title}. `;
  }
  switch (formDef.formId) {
    case 'restaurant_food_offer':
      return "Let's create your surplus food offer. I'll help you fill in the details. ";
    case 'donor_direct_offer':
      return "Let's set up your donation. I'll guide you step by step. ";
    case 'donor_celebrate_occasion':
      return "Let's plan your Celebrate with Purpose donation. ";
    case 'institution_create_need':
      return "Let's create your institutional resource request. ";
    default:
      return `I can help you complete the ${formDef.title}. `;
  }
}

function handleDeterministicFlow(params: {
  message: string;
  role: UserRole;
  targetLanguage: ChatbotLanguage;
  intentCategory: IntentCategory;
  keepTargetField?: string | null;
  navigationMatch?: { route: string | null; authorized: boolean; label: string };
  resumesDraft?: boolean;
  draftSession: DraftSessionState;
  context?: PostChatbotMessageInput['context'];
  clientAction?: NonNullable<PostChatbotMessageInput['context']>['clientAction'];
  now?: Date;
  timeZone?: string;
  startedAt: number;
}): ChatbotReplyData | null {
  const {
    role,
    targetLanguage,
    intentCategory,
    keepTargetField,
    navigationMatch,
    resumesDraft,
    draftSession,
    context,
    clientAction,
    now = new Date(),
    timeZone = DEFAULT_CHATBOT_TIMEZONE,
    startedAt,
  } = params;

  const makeTimings = (): ChatbotTimings => {
    const ms = Math.round(performance.now() - startedAt);
    return { backendProcessMs: ms, totalMs: ms };
  };

  // 0. Automatic Guided Form Initiation when opening a supported form
  if (clientAction === 'AUTO_INIT_FORM') {
    const formDef = resolveSupportedFormForContext(
      role,
      context?.currentRoute,
      context?.activeFormId
    );
    if (!formDef) return null;

    const existingSameDraft =
      draftSession.formId === formDef.formId
        ? draftSession.collectedValues ?? {}
        : {};
    const existingFormInputs = extractSafeFormInitValues(
      formDef,
      context?.formValues,
      context?.manuallyEditedFields,
      now,
      timeZone
    );
    // Preserve draftSession values while honoring manually edited fields on the form
    const manualSet = new Set(context?.manuallyEditedFields ?? []);
    const mergedValues: Record<string, unknown> = {
      ...existingFormInputs,
      ...existingSameDraft,
    };
    for (const key of manualSet) {
      if (existingFormInputs[key] !== undefined) {
        mergedValues[key] = existingFormInputs[key];
      } else if (
        context?.formValues &&
        key in context.formValues &&
        (context.formValues[key] === '' ||
          context.formValues[key] === null ||
          context.formValues[key] === undefined)
      ) {
        delete mergedValues[key];
      }
    }

    const hadDraftValues = Object.keys(existingSameDraft).length > 0;
    const missing = getMissingEssentialFields(
      formDef,
      mergedValues,
      now,
      timeZone
    );
    const summary = buildUserFacingSummary(formDef, mergedValues);

    // Transfer saved draft values into the mounted form without overwriting manual edits
    const transferCandidates = hadDraftValues
      ? preparePartialTransferFields(
          formDef,
          mergedValues,
          now,
          timeZone,
          targetLanguage
        ).filter((u) => !manualSet.has(u.field))
      : [];

    if (missing.length === 0) {
      const replyText =
        targetLanguage === 'hi'
          ? 'सभी आवश्यक विवरण तैयार हैं। कृपया फ़ॉर्म की समीक्षा करें और तैयार होने पर Submit पर क्लिक करें।'
          : targetLanguage === 'te'
            ? 'అన్ని అవసరమైన వివరాలు సిద్ధంగా ఉన్నాయి. దయచేసి ఫారమ్‌ను సరిచూసి Submit పై క్లిక్ చేయండి.'
            : "Great! All required details are already ready. Please review the form and click Submit when ready.";

      return {
        message: replyText,
        reply: replyText,
        language: targetLanguage,
        intent: 'auto_init_form',
        intentCategory: 'FILL_FORM',
        mode: draftSession.mode,
        action: transferCandidates.length > 0 ? 'FILL_FORM' : 'CONFIRM_FILL',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: transferCandidates,
        missingFields: [],
        rejectedFields: [],
        populateConfirmed: transferCandidates.length > 0,
        draftSession: {
          formId: formDef.formId,
          mode: draftSession.mode,
          status:
            transferCandidates.length > 0
              ? 'FORM_READY'
              : 'READY_FOR_CONFIRMATION',
          pendingField: null,
          missingFields: [],
          lastConfirmedField: draftSession.lastConfirmedField ?? null,
          keptFields: draftSession.keptFields ?? [],
          collectedValues: mergedValues,
        },
        draftSummary: summary,
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const intro = getAutoInitIntro(formDef, targetLanguage, hadDraftValues);
    const knownItem = String(
      mergedValues.directItemName ?? mergedValues.itemName ?? ''
    ).trim();
    const firstQ = getSingleFieldPromptQuestion(
      formDef,
      missing[0],
      targetLanguage,
      knownItem || undefined
    );
    const replyText =
      !hadDraftValues && targetLanguage === 'en'
        ? `${intro}First, ${firstQ.charAt(0).toLowerCase()}${firstQ.slice(1)}`
        : `${intro}${firstQ}`;

    return {
      message: replyText,
      reply: replyText,
      language: targetLanguage,
      intent: 'auto_init_form',
      intentCategory: 'FILL_FORM',
      mode: draftSession.mode,
      action: 'COLLECT_FORM',
      route: formDef.route,
      formId: formDef.formId,
      fieldUpdates: transferCandidates,
      missingFields: missing,
      rejectedFields: [],
      populateConfirmed: transferCandidates.length > 0,
      draftSession: {
        formId: formDef.formId,
        mode: draftSession.mode,
        status: 'COLLECTING',
        pendingField: missing[0] ?? null,
        missingFields: missing,
        lastConfirmedField: draftSession.lastConfirmedField ?? null,
        keptFields: draftSession.keptFields ?? [],
        collectedValues: mergedValues,
      },
      draftSummary: summary,
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 0.5. Confirm starting a fresh draft when user requested reset
  if (clientAction === 'CONFIRM_RESET_DRAFT') {
    const formDef = resolveSupportedFormForContext(
      role,
      context?.currentRoute,
      context?.activeFormId
    );
    const freshDraft = createEmptyDraftSession(draftSession.mode);
    if (formDef) {
      freshDraft.formId = formDef.formId;
      freshDraft.status = 'COLLECTING';
    }
    const missing = formDef
      ? getMissingEssentialFields(formDef, {}, now, timeZone)
      : [];
    const replyText = formDef
      ? `${getAutoInitIntro(formDef, targetLanguage, false)}${getSingleFieldPromptQuestion(formDef, missing[0] ?? 'itemName', targetLanguage)}`
      : CANCELLED_MESSAGES[targetLanguage];
    return {
      message: replyText,
      reply: replyText,
      language: targetLanguage,
      intent: 'reset_draft_confirmed',
      intentCategory: 'FILL_FORM',
      mode: freshDraft.mode,
      action: 'COLLECT_FORM',
      route: formDef?.route ?? null,
      formId: formDef?.formId ?? null,
      fieldUpdates: [],
      missingFields: missing,
      rejectedFields: [],
      populateConfirmed: false,
      draftSession: freshDraft,
      draftSummary: [],
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 1. PRIORITY NAVIGATION / HISTORY / TRACKING
  // Interrupts active conversation flow WITHOUT discarding existing draftSession!
  if (
    (intentCategory === 'NAVIGATION' ||
      intentCategory === 'HISTORY_QUERY' ||
      intentCategory === 'DONATION_TRACKING') &&
    navigationMatch
  ) {
    const replyText = getNavigationResponseText({
      language: targetLanguage,
      match: navigationMatch,
    });

    return {
      message: replyText,
      reply: replyText,
      language: targetLanguage,
      intent: intentCategory.toLowerCase(),
      intentCategory,
      mode: draftSession.mode,
      action:
        navigationMatch.authorized && navigationMatch.route
          ? 'NAVIGATE'
          : 'NONE',
      route: navigationMatch.authorized ? navigationMatch.route : null,
      formId: null,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession,
      draftSummary: [],
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 2. Resuming a suspended draft or agreeing to open form after DONATION_GUIDANCE
  if (resumesDraft && draftSession.formId) {
    const formDef = getFormDefinitionForRole(draftSession.formId, role);
    if (formDef) {
      const missing = getMissingEssentialFields(
        formDef,
        draftSession.collectedValues,
        now,
        timeZone
      );
      const summary = buildUserFacingSummary(
        formDef,
        draftSession.collectedValues
      );
      const itemName = String(
        draftSession.collectedValues.directItemName ??
          draftSession.collectedValues.itemName ??
          ''
      ).trim();
      const qtyVal =
        draftSession.collectedValues.directQuantity ??
        draftSession.collectedValues.quantity;
      const unitVal =
        draftSession.collectedValues.directUnit ??
        draftSession.collectedValues.unit ??
        '';
      const qtyLabel = qtyVal ? `${qtyVal} ${unitVal}`.trim() : undefined;

      const transferUpdates = preparePartialTransferFields(
        formDef,
        draftSession.collectedValues,
        now,
        timeZone
      );
      const ready = missing.length === 0;
      const replyText = ready
        ? formatSummaryMessage(formDef, summary, targetLanguage)
        : formatMissingFieldsQuestion(
            formDef,
            missing,
            targetLanguage,
            itemName || undefined,
            qtyLabel
          );

      return {
        message: replyText,
        reply: replyText,
        language: targetLanguage,
        intent:
          draftSession.status === 'GUIDANCE_OFFERED'
            ? 'accept_guidance_form'
            : 'resume_donation_draft',
        intentCategory: 'CREATE_DONATION',
        mode: draftSession.mode,
        action: ready ? 'CONFIRM_FILL' : 'COLLECT_FORM',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: !ready ? transferUpdates : [],
        missingFields: missing,
        rejectedFields: [],
        populateConfirmed: !ready && transferUpdates.length > 0,
        draftSession: {
          ...draftSession,
          status: ready ? 'READY_FOR_CONFIRMATION' : 'COLLECTING',
        },
        draftSummary: summary,
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }
  }

  // 3. Pending form switch confirmation
  if (draftSession.status === 'SWITCH_CONFIRMATION') {
    if (clientAction === 'CONFIRM_SWITCH') {
      const nextFormDef = getFormDefinitionForRole(
        draftSession.pendingSwitchFormId,
        role
      );
      if (nextFormDef) {
        const nextValues = draftSession.pendingSwitchValues ?? {};
        const missing = getMissingEssentialFields(nextFormDef, nextValues);
        const ready = missing.length === 0;
        const summary = buildUserFacingSummary(nextFormDef, nextValues);
        const replyText = ready
          ? formatSummaryMessage(nextFormDef, summary, targetLanguage)
          : formatMissingFieldsQuestion(nextFormDef, missing, targetLanguage);
        return {
          message: replyText,
          reply: replyText,
          language: targetLanguage,
          intent: 'switch_form_confirmed',
          intentCategory: 'FILL_FORM',
          mode: draftSession.mode,
          action: ready ? 'CONFIRM_FILL' : 'COLLECT_FORM',
          route: nextFormDef.route,
          formId: nextFormDef.formId,
          fieldUpdates: [],
          missingFields: missing,
          rejectedFields: [],
          populateConfirmed: false,
          draftSession: {
            formId: nextFormDef.formId,
            mode: draftSession.mode,
            status: ready ? 'READY_FOR_CONFIRMATION' : 'COLLECTING',
            collectedValues: nextValues,
          },
          draftSummary: summary,
          provider: 'deterministic',
          timings: makeTimings(),
        };
      }
    }

    if (clientAction === 'KEEP_CURRENT_DRAFT') {
      const curFormDef = getFormDefinitionForRole(draftSession.formId, role);
      if (curFormDef) {
        const missing = getMissingEssentialFields(
          curFormDef,
          draftSession.collectedValues
        );
        const ready = missing.length === 0;
        const summary = buildUserFacingSummary(
          curFormDef,
          draftSession.collectedValues
        );
        const replyText = ready
          ? formatSummaryMessage(curFormDef, summary, targetLanguage)
          : formatMissingFieldsQuestion(curFormDef, missing, targetLanguage);
        return {
          message: replyText,
          reply: replyText,
          language: targetLanguage,
          intent: 'keep_current_draft',
          intentCategory: 'FILL_FORM',
          mode: draftSession.mode,
          action: ready ? 'CONFIRM_FILL' : 'COLLECT_FORM',
          route: null,
          formId: curFormDef.formId,
          fieldUpdates: [],
          missingFields: missing,
          rejectedFields: [],
          populateConfirmed: false,
          draftSession: {
            formId: curFormDef.formId,
            mode: draftSession.mode,
            status: ready ? 'READY_FOR_CONFIRMATION' : 'COLLECTING',
            collectedValues: draftSession.collectedValues,
          },
          draftSummary: summary,
          provider: 'deterministic',
          timings: makeTimings(),
        };
      }
    }
  }

  // 4. Cancellation
  if (intentCategory === 'FORM_CANCELLATION' || clientAction === 'CANCEL_DRAFT') {
    const replyText = CANCELLED_MESSAGES[targetLanguage];
    return {
      message: replyText,
      reply: replyText,
      language: targetLanguage,
      intent: 'cancel_draft',
      intentCategory: 'FORM_CANCELLATION',
      mode: draftSession.mode,
      action: 'CANCEL_ACTION',
      route: null,
      formId: null,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession: createEmptyDraftSession(),
      draftSummary: [],
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 5. Edit draft button
  if (clientAction === 'EDIT_DRAFT') {
    const formDef = getFormDefinitionForRole(draftSession.formId, role);
    const missing = formDef
      ? getMissingEssentialFields(formDef, draftSession.collectedValues)
      : [];
    const replyText = EDIT_PROMPT_MESSAGES[targetLanguage];
    return {
      message: replyText,
      reply: replyText,
      language: targetLanguage,
      intent: 'edit_draft',
      intentCategory: 'UPDATE_FORM',
      mode: draftSession.mode,
      action: 'ASK_CLARIFICATION',
      route: null,
      formId: formDef?.formId ?? null,
      fieldUpdates: [],
      missingFields: missing,
      rejectedFields: [],
      populateConfirmed: false,
      draftSession: {
        ...draftSession,
        status: formDef ? 'COLLECTING' : 'IDLE',
      },
      draftSummary: formDef
        ? buildUserFacingSummary(formDef, draftSession.collectedValues)
        : [],
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 6. Explicit Form Confirmation -> populate real form (BLOCKED if missing required fields OR uncertain/unconfirmed fields)
  if (intentCategory === 'FORM_CONFIRMATION' || clientAction === 'CONFIRM_FILL') {
    const formDef = getFormDefinitionForRole(draftSession.formId, role);
    if (!formDef) return null;

    const uncertainFields = Array.isArray(draftSession.uncertainFields)
      ? draftSession.uncertainFields.filter((f) => Boolean(f))
      : [];
    const tentativeAddr = draftSession.uncertainValues?.pickupAddress;

    // If user explicitly confirmed an uncertain pickupAddress prompt in a dedicated confirmation turn, promote it cleanly
    if (
      uncertainFields.length === 1 &&
      uncertainFields[0] === 'pickupAddress' &&
      tentativeAddr &&
      clientAction !== 'CONFIRM_FILL' &&
      isAffirmativeConfirmation(params.message)
    ) {
      const updatedValues = {
        ...(draftSession.collectedValues ?? {}),
        ...(formDef.formId === 'restaurant_food_offer'
          ? { pickupAddress: tentativeAddr }
          : { _pickupAddress: tentativeAddr }),
      };
      const missingNow = getMissingEssentialFields(formDef, updatedValues, now, timeZone);
      const nextPatch = preparePartialTransferFields(
        formDef,
        formDef.formId === 'restaurant_food_offer'
          ? { pickupAddress: tentativeAddr }
          : { directDescription: composeDonorDescription(updatedValues) ?? tentativeAddr },
        now,
        timeZone
      );
      const confirmReply =
        missingNow.length === 0
          ? targetLanguage === 'hi'
            ? `ठीक है, मैंने पिकअप पता "${tentativeAddr}" सेट कर दिया है। कृपया फ़ॉर्म जांचें और Submit पर क्लिक करें।`
            : targetLanguage === 'te'
              ? `సరే, పికప్ చిరునామా "${tentativeAddr}" గా నమోదు చేశాను. దయచేసి వివరాలు సరిచూసి Submit పై క్లిక్ చేయండి.`
              : `Got it — confirmed pickup address "${tentativeAddr}". Please review the form and click Submit when ready.`
          : formatMissingFieldsQuestion(formDef, missingNow, targetLanguage);
      return {
        message: confirmReply,
        reply: confirmReply,
        language: targetLanguage,
        intent: 'confirm_uncertain_address',
        intentCategory: 'UPDATE_FORM',
        mode: draftSession.mode,
        action: missingNow.length === 0 ? 'FILL_FORM' : 'COLLECT_FORM',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: nextPatch,
        missingFields: missingNow,
        rejectedFields: [],
        populateConfirmed: nextPatch.length > 0,
        draftSession: {
          ...draftSession,
          formId: formDef.formId,
          status: missingNow.length === 0 ? 'FORM_READY' : 'COLLECTING',
          pendingField: missingNow[0] ?? null,
          missingFields: missingNow,
          lastConfirmedField: 'pickupAddress',
          uncertainFields: [],
          uncertainValues: {},
          collectedValues: updatedValues,
        },
        draftSummary: buildUserFacingSummary(formDef, updatedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    if (uncertainFields.length > 0) {
      const fieldNames = uncertainFields.join(', ');
      const warnReply =
        targetLanguage === 'hi'
          ? `फ़ॉर्म भरने से पहले कृपया इन अनिश्चित विवरणों (${fieldNames}) की पुष्टि या सुधार करें।`
          : targetLanguage === 'te'
            ? `ఫారమ్ నింపే ముందు దయచేసి ఈ వివరాలను (${fieldNames}) నిర్ధారించండి లేదా సరిచేయండి.`
            : `Before I fill the form, please confirm or correct the uncertain field(s): ${fieldNames}.`;
      return {
        message: warnReply,
        reply: warnReply,
        language: targetLanguage,
        intent: 'blocked_uncertain_confirmation',
        intentCategory: 'FORM_CONFIRMATION',
        mode: draftSession.mode,
        action: 'ASK_CLARIFICATION',
        route: null,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields: getMissingEssentialFields(
          formDef,
          draftSession.collectedValues,
          now,
          timeZone
        ),
        rejectedFields: uncertainFields.map((f) => ({
          field: f,
          reason: 'Uncertain transcription requires explicit confirmation.',
        })),
        populateConfirmed: false,
        draftSession: {
          ...draftSession,
          status: 'COLLECTING',
          pendingField: uncertainFields[0],
        },
        draftSummary: buildUserFacingSummary(formDef, draftSession.collectedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const missing = getMissingEssentialFields(
      formDef,
      draftSession.collectedValues,
      now,
      timeZone
    );
    if (missing.length > 0) {
      const replyText = formatMissingFieldsQuestion(
        formDef,
        missing,
        targetLanguage
      );
      return {
        message: replyText,
        reply: replyText,
        language: targetLanguage,
        intent: 'collect_missing_fields',
        intentCategory: 'FILL_FORM',
        mode: draftSession.mode,
        action: 'COLLECT_FORM',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields: missing,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          formId: formDef.formId,
          mode: draftSession.mode,
          status: 'COLLECTING',
          collectedValues: draftSession.collectedValues,
        },
        draftSummary: buildUserFacingSummary(formDef, draftSession.collectedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const fieldUpdates = prepareFormPopulationFields(
      formDef,
      draftSession.collectedValues,
      now,
      timeZone
    );
    const summary = buildUserFacingSummary(formDef, draftSession.collectedValues);
    const replyText = POPULATED_MESSAGES[targetLanguage];

    return {
      message: replyText,
      reply: replyText,
      language: targetLanguage,
      intent: 'populate_form',
      intentCategory: 'FORM_CONFIRMATION',
      mode: draftSession.mode,
      action: 'FILL_FORM',
      route: formDef.route,
      formId: formDef.formId,
      fieldUpdates,
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: true,
      draftSession: {
        formId: formDef.formId,
        mode: draftSession.mode,
        status: 'FORM_READY',
        pendingField: null,
        missingFields: [],
        lastConfirmedField: draftSession.lastConfirmedField ?? null,
        keptFields: draftSession.keptFields ?? [],
        collectedValues: draftSession.collectedValues,
      },
      draftSummary: summary,
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 7. Submission / publish request -> guide user to manually review & click Submit (never auto-submit, never overwrite fields)
  if (intentCategory === 'SUBMISSION_REQUEST') {
    const formDef =
      getFormDefinitionForRole(
        draftSession.formId ?? context?.activeFormId,
        role
      ) ?? resolveSupportedFormForContext(role, context?.currentRoute, context?.activeFormId);

    const safeFormInputs = formDef
      ? extractSafeFormInitValues(
          formDef,
          context?.formValues,
          context?.manuallyEditedFields,
          now,
          timeZone
        )
      : {};
    const mergedValues: Record<string, unknown> = {
      ...safeFormInputs,
      ...(draftSession.collectedValues ?? {}),
    };
    if (context?.activeFormId === formDef?.formId && context?.formValues) {
      for (const fieldKey of context.manuallyEditedFields ?? []) {
        const liveVal = context.formValues[fieldKey];
        if (liveVal === '' || liveVal === null || liveVal === undefined) {
          delete mergedValues[fieldKey];
        } else {
          mergedValues[fieldKey] = liveVal;
        }
      }
    }
    const missing = formDef
      ? getMissingEssentialFields(formDef, mergedValues, now, timeZone)
      : [];

    const uncertainNow = Array.isArray(draftSession.uncertainFields)
      ? draftSession.uncertainFields.filter(Boolean)
      : [];
    if (uncertainNow.length > 0) {
      const uncertainMsg =
        targetLanguage === 'hi'
          ? `सबमिट करने से पहले कृपया ${uncertainNow.join(', ')} की पुष्टि या सुधार करें।`
          : targetLanguage === 'te'
            ? `సమర్పించే ముందు దయచేసి ${uncertainNow.join(', ')} వివరాలను నిర్ధారించండి లేదా సరిచేయండి.`
            : `Before submitting, please confirm or correct the uncertain value for: ${uncertainNow.join(', ')}.`;
      return {
        message: uncertainMsg,
        reply: uncertainMsg,
        language: targetLanguage,
        intent: 'submission_uncertain_fields',
        intentCategory: 'SUBMISSION_REQUEST',
        mode: draftSession.mode,
        action: 'ASK_CLARIFICATION',
        route: null,
        formId: formDef?.formId ?? draftSession.formId ?? null,
        fieldUpdates: [],
        missingFields: missing,
        rejectedFields: uncertainNow.map((f) => ({
          field: f,
          reason: 'Uncertain transcription requires confirmation.',
        })),
        populateConfirmed: false,
        draftSession: {
          ...draftSession,
          status: 'COLLECTING',
          pendingField: uncertainNow[0],
        },
        draftSummary: formDef ? buildUserFacingSummary(formDef, mergedValues) : [],
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    if (!formDef || missing.length > 0) {
      const missingLabels = missing
        .map(
          (id) =>
            ESSENTIAL_FIELD_LABELS[id]?.[targetLanguage] ??
            formDef?.fields.find((f) => f.id === id)?.label ??
            id
        )
        .join(', ');
      const nextQ =
        formDef && missing[0]
          ? getSingleFieldPromptQuestion(formDef, missing[0], targetLanguage)
          : '';
      const incompleteReply =
        missing.length > 0
          ? targetLanguage === 'hi'
            ? `सबमिट करने से पहले अभी कुछ आवश्यक जानकारी बाकी है (${missingLabels})। ${nextQ}`
            : targetLanguage === 'te'
              ? `సమర్పించే ముందు కొన్ని అవసరమైన వివరాలు ఇంకా మిగిలి ఉన్నాయి (${missingLabels}). ${nextQ}`
              : `Your form cannot be submitted yet because the following required details are still missing: ${missingLabels}. ${nextQ}`.trim()
          : targetLanguage === 'hi'
            ? 'अभी कोई सक्रिय ड्राफ़्ट फ़ॉर्म तैयार नहीं है। कृपया पहले दान का विवरण भरें और फिर Submit बटन दबाएँ।'
            : targetLanguage === 'te'
              ? 'ఇప్పుడు సమర్పించడానికి సిద్ధంగా ఉన్న ఫారమ్ డ్రాఫ్ట్ లేదు. దయచేసి ముందుగా వివరాలు నింపండి.'
              : 'There is no completed form draft ready yet. Please fill in the required fields in the form before submitting.';

      return {
        message: incompleteReply,
        reply: incompleteReply,
        language: targetLanguage,
        intent: 'submission_missing_fields',
        intentCategory: 'SUBMISSION_REQUEST',
        mode: draftSession.mode,
        action: missing.length > 0 ? 'COLLECT_FORM' : 'ASK_CLARIFICATION',
        route: null,
        formId: formDef?.formId ?? draftSession.formId ?? null,
        fieldUpdates: [],
        missingFields: missing,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          ...draftSession,
          formId: formDef?.formId ?? draftSession.formId ?? null,
          status: formDef && missing.length > 0 ? 'COLLECTING' : draftSession.status,
          pendingField: missing[0] ?? null,
          missingFields: missing,
          collectedValues: mergedValues,
        },
        draftSummary: formDef ? buildUserFacingSummary(formDef, mergedValues) : [],
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const preparedFields = prepareFormPopulationFields(
      formDef,
      mergedValues,
      now,
      timeZone,
      targetLanguage
    );
    const manualSet = new Set(context?.manuallyEditedFields ?? []);
    const pendingPopulationUpdates = preparedFields.filter(
      (u) => !manualSet.has(u.field)
    );
    const liveFormValues =
      context?.activeFormId === formDef.formId ? context?.formValues : undefined;
    const liveFormHasAllEssentials =
      Boolean(liveFormValues) &&
      getMissingEssentialFields(
        formDef,
        liveFormValues ?? {},
        now,
        timeZone
      ).length === 0;
    const alreadyPopulated =
      draftSession.status === 'FORM_READY' || liveFormHasAllEssentials;

    if (!alreadyPopulated && pendingPopulationUpdates.length > 0) {
      const populatedAndReadyMsg =
        targetLanguage === 'hi'
          ? 'मैंने सभी सत्यापित विवरण फ़ॉर्म में भर दिए हैं। कृपया जानकारी की जांच करें और Submit बटन पर क्लिक करके मैन्युअल रूप से सबमिट करें।'
          : targetLanguage === 'te'
            ? 'అన్ని నిర్ధారించిన వివరాలను ఫారమ్‌లో నింపాను. దయచేసి వివరాలను సరిచూసి Submit బటన్ పై క్లిక్ చేసి మాన్యువల్‌గా సమర్పించండి.'
            : 'I have populated the form with your verified details. Please review the form carefully and click the Submit button manually when you are ready.';

      return {
        message: populatedAndReadyMsg,
        reply: populatedAndReadyMsg,
        language: targetLanguage,
        intent: 'populate_and_review_submit',
        intentCategory: 'SUBMISSION_REQUEST',
        mode: draftSession.mode,
        action: 'FILL_FORM',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: pendingPopulationUpdates,
        missingFields: [],
        rejectedFields: [],
        populateConfirmed: true,
        draftSession: {
          ...draftSession,
          formId: formDef.formId,
          status: 'FORM_READY',
          pendingField: null,
          missingFields: [],
          collectedValues: mergedValues,
        },
        draftSummary: buildUserFacingSummary(formDef, mergedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const readyMsg =
      targetLanguage === 'hi'
        ? 'आपका फ़ॉर्म समीक्षा के लिए तैयार है। कृपया विवरण जांचें और Submit बटन का उपयोग करके सबमिट करें।'
        : targetLanguage === 'te'
          ? 'మీ ఫారమ్ సమీక్షకు సిద్ధంగా ఉంది. దయచేసి వివరాలను సరిచూసి Submit బటన్ ద్వారా సమర్పించండి.'
          : 'Your form is ready for review. Please verify the details and submit it using the Submit button.';

    return {
      message: readyMsg,
      reply: readyMsg,
      language: targetLanguage,
      intent: 'submission_request',
      intentCategory: 'SUBMISSION_REQUEST',
      mode: draftSession.mode,
      action: 'FORM_READY',
      route: formDef.route,
      formId: formDef.formId,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession: {
        ...draftSession,
        formId: formDef.formId,
        status: 'FORM_READY',
        pendingField: null,
        missingFields: [],
        collectedValues: mergedValues,
      },
      draftSummary: buildUserFacingSummary(formDef, mergedValues),
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 8. KEEP_EXISTING_VALUE -> preserve existing field without creating any update or storing instruction prose
  if (intentCategory === 'KEEP_EXISTING_VALUE') {
    const formDef =
      getFormDefinitionForRole(
        draftSession.formId ?? context?.activeFormId,
        role
      ) ?? resolveSupportedFormForContext(role, context?.currentRoute, context?.activeFormId);

    if (!formDef) return null;

    const safeFormInputs = extractSafeFormInitValues(
      formDef,
      context?.formValues,
      context?.manuallyEditedFields,
      now,
      timeZone
    );
    const mergedValues: Record<string, unknown> = {
      ...safeFormInputs,
      ...(draftSession.collectedValues ?? {}),
    };
    if (context?.activeFormId === formDef?.formId && context?.formValues) {
      for (const fieldKey of context.manuallyEditedFields ?? []) {
        const liveVal = context.formValues[fieldKey];
        if (liveVal === '' || liveVal === null || liveVal === undefined) {
          delete mergedValues[fieldKey];
        } else {
          mergedValues[fieldKey] = liveVal;
        }
      }
    }
    const missingBefore = getMissingEssentialFields(
      formDef,
      mergedValues,
      now,
      timeZone
    );
    const targetField =
      keepTargetField ?? draftSession.pendingField ?? missingBefore[0] ?? null;

    if (!targetField) {
      const clarifyMsg =
        targetLanguage === 'hi'
          ? 'कृपया बताएं कि आप कौन सा फ़ील्ड पहले जैसा रखना चाहते हैं?'
          : targetLanguage === 'te'
            ? 'మీరు ఏ వివరాలను మార్చకుండా ఉంచాలనుకుంటున్నారో దయచేసి తెలియజేయండి?'
            : 'Which field would you like me to keep as it is?';
      return {
        message: clarifyMsg,
        reply: clarifyMsg,
        language: targetLanguage,
        intent: 'keep_existing_clarify',
        intentCategory: 'KEEP_EXISTING_VALUE',
        mode: draftSession.mode,
        action: 'ASK_CLARIFICATION',
        route: null,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields: missingBefore,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          ...draftSession,
          formId: formDef.formId,
          collectedValues: mergedValues,
        },
        draftSummary: buildUserFacingSummary(formDef, mergedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const fieldLabel =
      ESSENTIAL_FIELD_LABELS[targetField]?.[targetLanguage] ??
      formDef.fields.find((f) => f.id === targetField)?.label ??
      targetField;
    const rawExisting =
      draftSession.collectedValues?.[targetField] ??
      context?.formValues?.[targetField];
    const targetFieldDef = formDef.fields.find((f) => f.id === targetField);
    const hasExistingValue =
      rawExisting !== undefined &&
      rawExisting !== null &&
      String(rawExisting).trim() !== '' &&
      (targetFieldDef
        ? isFieldValidAndPresent(
            targetFieldDef,
            { [targetField]: rawExisting },
            now,
            timeZone
          )
        : true);

    if (!hasExistingValue) {
      const emptyMsg =
        targetLanguage === 'hi'
          ? `अभी ${fieldLabel} का कोई मौजूदा मान सहेजा नहीं है। ${getSingleFieldPromptQuestion(formDef, targetField, targetLanguage)}`
          : targetLanguage === 'te'
            ? `ప్రస్తుతం ${fieldLabel} కోసం ముందుగా సేవ్ చేసిన విలువ లేదు. ${getSingleFieldPromptQuestion(formDef, targetField, targetLanguage)}`
            : `There is no existing value saved for ${fieldLabel} yet. ${getSingleFieldPromptQuestion(formDef, targetField, targetLanguage)}`;
      return {
        message: emptyMsg,
        reply: emptyMsg,
        language: targetLanguage,
        intent: 'keep_existing_missing',
        intentCategory: 'KEEP_EXISTING_VALUE',
        mode: draftSession.mode,
        action: 'ASK_CLARIFICATION',
        route: null,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields: missingBefore,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          ...draftSession,
          formId: formDef.formId,
          status: 'COLLECTING',
          pendingField: targetField,
          missingFields: missingBefore,
          collectedValues: mergedValues,
        },
        draftSummary: buildUserFacingSummary(formDef, mergedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    // Preserve valid existing value in state without generating a fieldUpdate
    mergedValues[targetField] = rawExisting;
    const prevKept = Array.isArray(draftSession.keptFields)
      ? draftSession.keptFields
      : [];
    const nextKept = prevKept.includes(targetField)
      ? prevKept
      : [...prevKept, targetField];
    const missingAfter = getMissingEssentialFields(
      formDef,
      mergedValues,
      now,
      timeZone
    );
    const nextPending = missingAfter[0] ?? null;

    if (missingAfter.length === 0) {
      const doneMsg =
        targetLanguage === 'hi'
          ? `ठीक है, मैं मौजूदा ${fieldLabel} को वैसा ही रखूँगा। आपका फ़ॉर्म समीक्षा के लिए तैयार है — कृपया विवरण जांचें और Submit बटन दबाएँ।`
          : targetLanguage === 'te'
            ? `సరే, ప్రస్తుత ${fieldLabel} విలువను అలాగే ఉంచుతాను. మీ ఫారమ్ సమీక్షకు సిద్ధంగా ఉంది — దయచేసి సరిచూసి Submit పై క్లిక్ చేయండి.`
            : `Okay, I'll keep the existing ${fieldLabel} as it is. Your form is now ready for review — please verify the details and submit it using the Submit button.`;
      return {
        message: doneMsg,
        reply: doneMsg,
        language: targetLanguage,
        intent: 'keep_existing_value',
        intentCategory: 'KEEP_EXISTING_VALUE',
        mode: draftSession.mode,
        action: 'FORM_READY',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields: [],
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          ...draftSession,
          formId: formDef.formId,
          status: 'FORM_READY',
          pendingField: null,
          missingFields: [],
          lastConfirmedField: targetField,
          keptFields: nextKept,
          collectedValues: mergedValues,
        },
        draftSummary: buildUserFacingSummary(formDef, mergedValues),
        provider: 'deterministic',
        timings: makeTimings(),
      };
    }

    const nextQ = getSingleFieldPromptQuestion(
      formDef,
      nextPending!,
      targetLanguage
    );
    const keepContinueMsg =
      targetLanguage === 'hi'
        ? `ठीक है, मैं मौजूदा ${fieldLabel} को वैसा ही रखूँगा। ${nextQ}`
        : targetLanguage === 'te'
          ? `సరే, ప్రస్తుత ${fieldLabel} విలువను అలాగే ఉంచుతాను. ${nextQ}`
          : `Okay, I'll keep the existing ${fieldLabel} as it is. ${nextQ}`;

    return {
      message: keepContinueMsg,
      reply: keepContinueMsg,
      language: targetLanguage,
      intent: 'keep_existing_value',
      intentCategory: 'KEEP_EXISTING_VALUE',
      mode: draftSession.mode,
      action: 'COLLECT_FORM',
      route: formDef.route,
      formId: formDef.formId,
      fieldUpdates: [],
      missingFields: missingAfter,
      rejectedFields: [],
      populateConfirmed: false,
      draftSession: {
        ...draftSession,
        formId: formDef.formId,
        status: 'COLLECTING',
        pendingField: nextPending,
        missingFields: missingAfter,
        lastConfirmedField: targetField,
        keptFields: nextKept,
        collectedValues: mergedValues,
      },
      draftSummary: buildUserFacingSummary(formDef, mergedValues),
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  // 9. Submission guidance questions ("What happens after I submit?", "How do I submit?")
  if (intentCategory === 'FORM_SUBMISSION_GUIDANCE') {
    const guidanceReply =
      targetLanguage === 'hi'
        ? 'जब आप Submit बटन दबाकर अपना फ़ॉर्म सबमिट करते हैं, तो HRIDAYA आपकी प्रविष्टि को सहेजता है और स्मार्ट मैचिंग व सत्यापित संस्थानों के लिए इसे उपलब्ध कराता है। आप डैशबोर्ड के इतिहास टैब में स्थिति ट्रैक कर सकते हैं।'
        : targetLanguage === 'te'
          ? 'మీరు Submit బటన్ ద్వారా ఫారమ్ సమర్పించిన తర్వాత, HRIDAYA మీ వివరాలను సేవ్ చేసి స్మార్ట్ మ్యాచింగ్ మరియు ధృవీకరించబడిన సంస్థలకు అందుబాటులో ఉంచుతుంది. మీరు మీ డాష్‌బోర్డ్‌లో స్థితిని ట్రాక్ చేయవచ్చు.'
          : 'Once you review your details and click the Submit button, HRIDAYA saves your submission and runs smart matching/safety verification to connect it with nearby verified recipients. You can track all status updates directly in your dashboard.';
    return {
      message: guidanceReply,
      reply: guidanceReply,
      language: targetLanguage,
      intent: 'form_submission_guidance',
      intentCategory: 'FORM_SUBMISSION_GUIDANCE',
      mode: draftSession.mode,
      action: 'ANSWER',
      route: null,
      formId: draftSession.formId,
      fieldUpdates: [],
      missingFields: draftSession.missingFields ?? [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession,
      draftSummary: [],
      provider: 'deterministic',
      timings: makeTimings(),
    };
  }

  return null;
}

export function sanitizeAndValidateModelOutput(params: {
  rawText: string;
  role: UserRole;
  intentCategory: IntentCategory;
  context?: PostChatbotMessageInput['context'];
  targetLanguage?: ChatbotLanguage;
  provider?: AIProviderName;
  draftSession?: DraftSessionState;
  mode?: DraftMode;
  timings?: ChatbotTimings;
}): ChatbotReplyData {
  const {
    rawText,
    role,
    intentCategory,
    context,
    targetLanguage = 'en',
    provider = 'ollama',
    draftSession = createEmptyDraftSession(),
    mode = draftSession.mode ?? 'GUIDED',
    timings = { backendProcessMs: 0, totalMs: 0 },
  } = params;

  const cleaned = stripThinkingContent(rawText);
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateBase = (fenceMatch ? fenceMatch[1] : cleaned).trim();
  const extractedObject = extractFirstJsonObject(candidateBase);
  const candidateJson = extractedObject ?? candidateBase;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(candidateJson);
  } catch {
    const extracted = tryExtractPartialMessage(candidateBase);
    if (extracted) {
      return buildSafeTextFallback({
        text: extracted,
        targetLanguage,
        intentCategory,
        provider,
        draftSession,
        timings,
      });
    }
    if (
      cleaned.length > 0 &&
      !cleaned.startsWith('{') &&
      !cleaned.startsWith('[')
    ) {
      return buildSafeTextFallback({
        text: cleaned,
        targetLanguage,
        intentCategory,
        provider,
        draftSession,
        timings,
      });
    }
    return buildSafeTextFallback({
      text: FALLBACK_UNAVAILABLE_MESSAGES[targetLanguage],
      targetLanguage,
      intentCategory,
      provider,
      draftSession,
      timings,
    });
  }

  const validated = rawModelResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    const fallbackText =
      typeof (parsedJson as { message?: unknown; reply?: unknown })?.message ===
      'string'
        ? stripThinkingContent(
            String((parsedJson as { message: string }).message)
          )
        : typeof (parsedJson as { reply?: unknown })?.reply === 'string'
          ? stripThinkingContent(
              String((parsedJson as { reply: string }).reply)
            )
          : '';
    if (fallbackText) {
      return buildSafeTextFallback({
        text: fallbackText,
        targetLanguage,
        intentCategory,
        provider,
        draftSession,
        timings,
      });
    }
    return buildSafeTextFallback({
      text: FALLBACK_UNAVAILABLE_MESSAGES[targetLanguage],
      targetLanguage,
      intentCategory,
      provider,
      draftSession,
      timings,
    });
  }

  const rawTextOut =
    stripThinkingContent(
      validated.data.message ?? validated.data.reply ?? ''
    ) || FALLBACK_UNAVAILABLE_MESSAGES[targetLanguage];
  const allowedRoutes = getAllowedRoutesForRole(role);
  const requestedRoute = validated.data.route?.trim() || null;
  const isRouteAllowed =
    requestedRoute !== null && allowedRoutes.includes(requestedRoute);
  const routeWasRejected = requestedRoute !== null && !isRouteAllowed;

  const rawAction = validated.data.action?.trim() ?? 'NONE';
  const isKnownAction = (CHATBOT_ACTIONS as readonly string[]).includes(
    rawAction
  );
  let finalAction: ChatbotAction = isKnownAction
    ? (rawAction as ChatbotAction)
    : 'NONE';

  const isNonFormQuery =
    intentCategory === 'GENERAL_QUERY' ||
    intentCategory === 'DONATION_GUIDANCE' ||
    intentCategory === 'FORM_SUBMISSION_GUIDANCE';

  if (isNonFormQuery) {
    const declaredLang = normalizeLanguageCode(validated.data.language);
    const resolvedLang = detectLanguageFromText(
      rawTextOut,
      declaredLang ?? targetLanguage
    );
    return {
      message: routeWasRejected ? ACCESS_DENIED_MESSAGES[resolvedLang] : rawTextOut,
      reply: routeWasRejected ? ACCESS_DENIED_MESSAGES[resolvedLang] : rawTextOut,
      language: resolvedLang,
      intent:
        validated.data.intent?.trim().slice(0, 80) ||
        intentCategory.toLowerCase(),
      intentCategory,
      mode: draftSession.mode,
      action: routeWasRejected
        ? 'NONE'
        : isRouteAllowed && finalAction === 'NAVIGATE'
          ? 'NAVIGATE'
          : 'ANSWER',
      route: isRouteAllowed && finalAction === 'NAVIGATE' ? requestedRoute : null,
      formId: draftSession.formId,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession,
      draftSummary: [],
      provider,
      timings,
    };
  }

  const modelFormId = validated.data.formId?.trim() || null;
  const activeDraftFormId = draftSession.formId || null;
  const resolvedFormId =
    modelFormId || activeDraftFormId || context?.activeFormId || null;
  const formDef = getFormDefinitionForRole(resolvedFormId, role);

  if (modelFormId && !formDef) {
    const deniedMsg = ACCESS_DENIED_MESSAGES[targetLanguage];
    return {
      message: deniedMsg,
      reply: deniedMsg,
      language: targetLanguage,
      intent: 'unauthorized_form',
      intentCategory,
      mode,
      action: 'NONE',
      route: null,
      formId: null,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession,
      draftSummary: [],
      provider,
      timings,
    };
  }

  if (routeWasRejected) {
    return {
      message: ACCESS_DENIED_MESSAGES[targetLanguage],
      reply: ACCESS_DENIED_MESSAGES[targetLanguage],
      language: targetLanguage,
      intent: 'unauthorized_route',
      intentCategory,
      mode,
      action: 'NONE',
      route: null,
      formId: null,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      populateConfirmed: false,
      draftSession,
      draftSummary: [],
      provider,
      timings,
    };
  }

  const isExplicitFormIntent =
    intentCategory === 'CREATE_DONATION' ||
    intentCategory === 'FILL_FORM' ||
    intentCategory === 'UPDATE_FORM';

  if (formDef && isExplicitFormIntent) {
    const baseCollected: Record<string, unknown> = {
      ...extractSafeProfileDefaults(formDef, context?.formValues),
      ...(draftSession.formId === formDef.formId
        ? draftSession.collectedValues ?? {}
        : {}),
    };

    const validation = validateProposedFieldUpdates({
      formDef,
      updates: validated.data.fieldUpdates ?? [],
      manuallyEditedFields: context?.manuallyEditedFields,
      allowOverwriteManual: true,
      language: targetLanguage,
    });

    for (const upd of validation.accepted) {
      if (upd.value === '' || upd.value === null) {
        delete baseCollected[upd.field];
      } else {
        baseCollected[upd.field] = upd.value;
      }
    }

    const missingFields = getMissingEssentialFields(formDef, baseCollected);
    const draftSummary = buildUserFacingSummary(formDef, baseCollected);

    if (validation.rejected.length > 0) {
      const reasonNote = validation.rejected.map((r) => r.reason).join(' ');
      return {
        message: reasonNote,
        reply: reasonNote,
        language: targetLanguage,
        intent: 'validation_error',
        intentCategory,
        mode,
        action: 'ASK_CLARIFICATION',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields,
        rejectedFields: validation.rejected,
        populateConfirmed: false,
        draftSession: {
          formId: formDef.formId,
          mode,
          status: 'COLLECTING',
          collectedValues: baseCollected,
        },
        draftSummary,
        provider,
        timings,
      };
    }

    if (missingFields.length === 0) {
      const summaryMsg = formatSummaryMessage(
        formDef,
        draftSummary,
        targetLanguage
      );
      return {
        message: summaryMsg,
        reply: summaryMsg,
        language: targetLanguage,
        intent: 'confirm_fill',
        intentCategory,
        mode,
        action: 'CONFIRM_FILL',
        route: formDef.route,
        formId: formDef.formId,
        fieldUpdates: [],
        missingFields: [],
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          formId: formDef.formId,
          mode,
          status: 'READY_FOR_CONFIRMATION',
          collectedValues: baseCollected,
        },
        draftSummary,
        provider,
        timings,
      };
    }

    const itemName = String(
      baseCollected.directItemName ?? baseCollected.itemName ?? ''
    ).trim();
    const qtyVal = baseCollected.directQuantity ?? baseCollected.quantity;
    const unitVal = baseCollected.directUnit ?? baseCollected.unit ?? '';
    const qtyLabel = qtyVal ? `${qtyVal} ${unitVal}`.trim() : undefined;
    const msgOut =
      rawTextOut ||
      formatMissingFieldsQuestion(
        formDef,
        missingFields,
        targetLanguage,
        itemName || undefined,
        qtyLabel
      );

    return {
      message: msgOut,
      reply: msgOut,
      language: detectLanguageFromText(msgOut, targetLanguage),
      intent: validated.data.intent?.trim().slice(0, 80) || 'collect_form',
      intentCategory,
      mode,
      action: intentCategory === 'UPDATE_FORM' ? 'UPDATE_FIELD' : 'COLLECT_FORM',
      route: formDef.route,
      formId: formDef.formId,
      fieldUpdates: [],
      missingFields,
      rejectedFields: [],
      populateConfirmed: false,
      draftSession: {
        formId: formDef.formId,
        mode,
        status: 'COLLECTING',
        collectedValues: baseCollected,
      },
      draftSummary,
      provider,
      timings,
    };
  }

  let finalRoute: string | null = isRouteAllowed ? requestedRoute : null;
  if (finalAction === 'NAVIGATE' && !finalRoute) {
    finalAction = 'ANSWER';
  }
  if (
    finalAction === 'FILL_FORM' ||
    finalAction === 'UPDATE_FIELD' ||
    finalAction === 'FORM_READY'
  ) {
    finalAction = finalRoute ? 'NAVIGATE' : 'ANSWER';
  }

  const declaredLang = normalizeLanguageCode(validated.data.language);
  const resolvedLanguage = detectLanguageFromText(
    rawTextOut,
    declaredLang ?? targetLanguage
  );

  return {
    message: rawTextOut,
    reply: rawTextOut,
    language: resolvedLanguage,
    intent:
      validated.data.intent?.trim().slice(0, 80) || intentCategory.toLowerCase(),
    intentCategory,
    mode,
    action: finalAction,
    route: finalRoute,
    formId: null,
    fieldUpdates: [],
    missingFields: [],
    rejectedFields: [],
    populateConfirmed: false,
    draftSession,
    draftSummary: [],
    provider,
    timings,
  };
}

function isDevDiagnosticsEnabled(): boolean {
  return process.env.NODE_ENV === 'development';
}

function redactSensitiveForLog(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]')
    .slice(0, 240);
}

function logBackendDiagnostic(payload: Record<string, unknown>): void {
  if (!isDevDiagnosticsEnabled()) return;
  console.info('[Chatbot Diag][Backend]', JSON.stringify(payload));
}

export async function generateChatbotReply(params: {
  requestId?: string;
  userId: string;
  role: UserRole;
  input: PostChatbotMessageInput;
  ollamaTimeoutMs?: number;
  groqTimeoutMs?: number;
  timeoutMs?: number;
  now?: Date;
}): Promise<ChatbotReplyData> {
  const startedAt = performance.now();
  const requestId = params.requestId ?? 'local';
  const clientRequestId = params.input.context?.clientRequestId?.trim();
  const now = params.now ?? new Date();
  const timeZone = resolveSafeTimeZone(params.input.context?.timezone);

  if (clientRequestId) {
    const cacheKey = `${params.userId}:${clientRequestId}`;
    const cached = chatbotIdempotencyCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.reply;
    }
  }

  enforceChatbotRateLimit(params.userId);

  const preferredLanguage = normalizeLanguageCode(
    params.input.language ?? params.input.context?.preferredLanguage
  );
  const targetLanguage =
    params.input.context?.clientAction && preferredLanguage
      ? preferredLanguage
      : detectLanguageFromText(params.input.message, preferredLanguage);

  const currentDraftSession: DraftSessionState =
    params.input.context?.draftSession ?? createEmptyDraftSession();
  const inferredMode: DraftMode = detectAutonomousModeIntent(
    params.input.message
  )
    ? 'AUTONOMOUS'
    : currentDraftSession.mode ?? 'GUIDED';

  // STEP 1: Classify EVERY incoming user message independently BEFORE using active draft state
  const classified = classifyMessageIntent({
    message: params.input.message,
    role: params.role,
    draftSession: currentDraftSession,
    activeFormId: params.input.context?.activeFormId,
    clientAction: params.input.context?.clientAction,
  });

  const finalizeReply = (reply: ChatbotReplyData): ChatbotReplyData => {
    logBackendDiagnostic({
      requestId,
      role: params.role,
      originalMessage: redactSensitiveForLog(params.input.message),
      detectedIntent: reply.intent,
      classifierResult: {
        category: classified.category,
        subIntent: classified.subIntent ?? null,
        interruptsActiveDraft: classified.interruptsActiveDraft,
        resumesDraft: Boolean(classified.resumesDraft),
        navigationMatch: classified.navigationMatch ?? null,
        targetFormId: classified.targetFormId ?? null,
      },
      hadActiveDraft:
        currentDraftSession.status !== 'IDLE' ||
        Boolean(currentDraftSession.formId),
      pendingFieldBefore: currentDraftSession.pendingField ?? null,
      pendingFieldAfter: reply.draftSession.pendingField ?? null,
      lastConfirmedField: reply.draftSession.lastConfirmedField ?? null,
      draftStatusBefore: currentDraftSession.status,
      draftStatusAfter: reply.draftSession.status,
      selectedAction: reply.action,
      selectedDestination: reply.route,
      extractedFields: reply.draftSession.collectedValues,
      generatedFormPatch: reply.fieldUpdates,
      populateConfirmed: reply.populateConfirmed,
      validationResult: {
        missingFields: reply.missingFields,
        rejectedFields: reply.rejectedFields,
      },
      responseAction: reply.action,
      provider: reply.provider,
      timings: reply.timings,
    });
    if (clientRequestId) {
      if (chatbotIdempotencyCache.size >= IDEMPOTENCY_MAX_ENTRIES) {
        const oldestKey = chatbotIdempotencyCache.keys().next().value;
        if (oldestKey) chatbotIdempotencyCache.delete(oldestKey);
      }
      chatbotIdempotencyCache.set(`${params.userId}:${clientRequestId}`, {
        expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
        reply,
      });
    }
    return reply;
  };

  // STEP 2: Fast deterministic path for Auto-Init, Navigation, History, Tracking, Resume, Cancellation, Confirmation, Submit/Keep
  const deterministicReply = handleDeterministicFlow({
    message: params.input.message,
    role: params.role,
    targetLanguage,
    intentCategory: classified.category,
    keepTargetField: classified.keepTargetField,
    navigationMatch: classified.navigationMatch,
    resumesDraft: classified.resumesDraft,
    draftSession: { ...currentDraftSession, mode: inferredMode },
    context: params.input.context,
    clientAction: params.input.context?.clientAction,
    now,
    timeZone,
    startedAt,
  });

  if (deterministicReply) {
    console.info(
      `[Chatbot AI] Deterministic intentCategory=${deterministicReply.intentCategory} action=${deterministicReply.action} ms=${deterministicReply.timings.totalMs}`
    );
    return finalizeReply(deterministicReply);
  }

  // STEP 3: Form-filling & field-update workflow ONLY when intent actually requires it
  const isFormIntent =
    classified.category === 'CREATE_DONATION' ||
    classified.category === 'FILL_FORM' ||
    classified.category === 'UPDATE_FORM';

  const targetFormDef = isFormIntent
    ? getFormDefinitionForRole(
        classified.targetFormId ?? currentDraftSession.formId,
        params.role
      )
    : null;

  let draftForTurn: DraftSessionState = {
    ...currentDraftSession,
    mode: inferredMode,
  };

  if (isFormIntent && targetFormDef) {
    // IMPORTANT: For UPDATE_FORM or active form continuation, ALWAYS preserve previously collectedValues
    // even if status was CONFIRMED_POPULATED, FORM_READY, or READY_FOR_CONFIRMATION!
    const shouldPreserveExisting =
      currentDraftSession.formId === targetFormDef.formId &&
      (classified.category === 'UPDATE_FORM' ||
        classified.category === 'FILL_FORM' ||
        (currentDraftSession.status !== 'CONFIRMED_POPULATED' &&
          currentDraftSession.status !== 'FORM_READY'));

    const baseCollected: Record<string, unknown> = shouldPreserveExisting
      ? { ...(currentDraftSession.collectedValues ?? {}) }
      : {
          ...extractSafeProfileDefaults(
            targetFormDef,
            params.input.context?.formValues
          ),
        };

    // Check unsupported / ambiguous update requests before extracting
    if (classified.category === 'UPDATE_FORM') {
      const check = detectUnsupportedOrAmbiguousUpdate(
        params.input.message,
        targetFormDef,
        targetLanguage
      );
      if (check) {
        const ms = Math.round(performance.now() - startedAt);
        return finalizeReply({
          message: check.reply,
          reply: check.reply,
          language: targetLanguage,
          intent:
            check.kind === 'UNSUPPORTED'
              ? 'unsupported_field_update'
              : 'ambiguous_field_update',
          intentCategory: 'UPDATE_FORM',
          mode: inferredMode,
          action: check.kind === 'AMBIGUOUS' ? 'ASK_CLARIFICATION' : 'NONE',
          route: null,
          formId: targetFormDef.formId,
          fieldUpdates: [],
          missingFields: getMissingEssentialFields(targetFormDef, baseCollected),
          rejectedFields: [],
          populateConfirmed: false,
          draftSession: {
            ...currentDraftSession,
            formId: targetFormDef.formId,
            collectedValues: baseCollected,
          },
          draftSummary: buildUserFacingSummary(targetFormDef, baseCollected),
          provider: 'deterministic',
          timings: { backendProcessMs: ms, totalMs: ms },
        });
      }
    }

    const currentMissing = getMissingEssentialFields(
      targetFormDef,
      baseCollected,
      now,
      timeZone
    );
    const pendingFieldForTurn =
      currentDraftSession.pendingField &&
      currentMissing.includes(currentDraftSession.pendingField)
        ? currentDraftSession.pendingField
        : currentMissing[0] ?? null;
    const orderedMissingForExtraction = pendingFieldForTurn
      ? [
          pendingFieldForTurn,
          ...currentMissing.filter((f) => f !== pendingFieldForTurn),
        ]
      : currentMissing;

    const extracted = extractEssentialDonationUpdates({
      message: params.input.message,
      formDef: targetFormDef,
      currentValues: baseCollected,
      missingEssential: orderedMissingForExtraction,
      isCollectingFollowUp:
        currentDraftSession.status === 'COLLECTING' ||
        currentDraftSession.status === 'FORM_READY' ||
        classified.category === 'UPDATE_FORM',
      lastConfirmedField: currentDraftSession.lastConfirmedField ?? null,
      speechConfidence: params.input.context?.speechConfidence,
      language: targetLanguage,
      now,
      timeZone,
    });

    if (extracted.uncertainAddressCandidate) {
      const ms = Math.round(performance.now() - startedAt);
      const confirmAddrMsg =
        targetLanguage === 'hi'
          ? `क्या आप चाहते हैं कि मैं पिकअप पता "${extracted.uncertainAddressCandidate}" के रूप में लिखूँ? कृपया स्पष्ट पता बताएं या इसकी पुष्टि करें।`
          : targetLanguage === 'te'
            ? `పికప్ చిరునామాగా "${extracted.uncertainAddressCandidate}" ని నమోదు చేయమంటారా? దయచేసి స్పష్టమైన చిరునామా ఇవ్వండి లేదా నిర్ధారించండి.`
            : `I understood your pickup address as "${extracted.uncertainAddressCandidate}". Could you confirm or share the exact pickup address?`;
      return finalizeReply({
        message: confirmAddrMsg,
        reply: confirmAddrMsg,
        language: targetLanguage,
        intent: 'confirm_pickup_address',
        intentCategory: classified.category,
        mode: inferredMode,
        action: 'ASK_CLARIFICATION',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: currentMissing,
        rejectedFields: [
          {
            field: 'pickupAddress',
            reason: 'Uncertain transcription requires confirmation before applying.',
          },
        ],
        populateConfirmed: false,
        draftSession: {
          ...currentDraftSession,
          formId: targetFormDef.formId,
          mode: inferredMode,
          status: 'COLLECTING',
          pendingField: 'pickupAddress',
          missingFields: currentMissing,
          uncertainFields: ['pickupAddress'],
          uncertainValues: {
            ...(currentDraftSession.uncertainValues ?? {}),
            pickupAddress: extracted.uncertainAddressCandidate,
          },
          collectedValues: baseCollected,
        },
        draftSummary: buildUserFacingSummary(targetFormDef, baseCollected),
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    if (extracted.ambiguousTimeTarget) {
      const ms = Math.round(performance.now() - startedAt);
      const clarifyMsg =
        targetLanguage === 'hi'
          ? 'क्या आप तैयार करने का समय (prepared time) बदलना चाहते हैं या उपलब्धता समाप्ति समय (expiry time)?'
          : targetLanguage === 'te'
            ? 'మీరు తయారు చేసిన సమయం (preparation time) మార్చాలనుకుంటున్నారా లేక అందుబాటులో ఉండే గడువు సమయం (expiry time) మార్చాలనుకుంటున్నారా?'
            : 'Do you want to change the preparation time or the availability expiry time?';
      return finalizeReply({
        message: clarifyMsg,
        reply: clarifyMsg,
        language: targetLanguage,
        intent: 'ambiguous_datetime_target',
        intentCategory: classified.category,
        mode: inferredMode,
        action: 'ASK_CLARIFICATION',
        route: null,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: currentMissing,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          ...currentDraftSession,
          formId: targetFormDef.formId,
          mode: inferredMode,
          collectedValues: baseCollected,
        },
        draftSummary: buildUserFacingSummary(targetFormDef, baseCollected),
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    if (extracted.validationErrors.length > 0) {
      const ms = Math.round(performance.now() - startedAt);
      const reasonText = extracted.validationErrors.map((e) => e.reason).join(' ');
      return finalizeReply({
        message: reasonText,
        reply: reasonText,
        language: targetLanguage,
        intent: 'validation_error',
        intentCategory: classified.category,
        mode: inferredMode,
        action: 'ASK_CLARIFICATION',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: currentMissing,
        rejectedFields: extracted.validationErrors,
        populateConfirmed: false,
        draftSession: {
          formId: targetFormDef.formId,
          mode: inferredMode,
          status: 'COLLECTING',
          collectedValues: baseCollected,
        },
        draftSummary: buildUserFacingSummary(targetFormDef, baseCollected),
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    const validated = validateProposedFieldUpdates({
      formDef: targetFormDef,
      updates: extracted.fieldUpdates,
      manuallyEditedFields: params.input.context?.manuallyEditedFields,
      allowOverwriteManual:
        classified.category === 'UPDATE_FORM' ||
        extracted.fieldUpdates.length > 0 && classified.category !== 'FILL_FORM',
      now,
      timeZone,
      language: targetLanguage,
    });

    if (validated.rejected.length > 0) {
      const ms = Math.round(performance.now() - startedAt);
      const reasonText = validated.rejected.map((r) => r.reason).join(' ');
      const localizedErr =
        targetLanguage === 'hi'
          ? `कृपया सही मान दर्ज करें। ${reasonText}`
          : targetLanguage === 'te'
            ? `దయచేసి సరైన విలువను నమోదు చేయండి. ${reasonText}`
            : reasonText;
      return finalizeReply({
        message: localizedErr,
        reply: localizedErr,
        language: targetLanguage,
        intent: 'validation_error',
        intentCategory: classified.category,
        mode: inferredMode,
        action: 'ASK_CLARIFICATION',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: currentMissing,
        rejectedFields: validated.rejected,
        populateConfirmed: false,
        draftSession: {
          ...currentDraftSession,
          formId: targetFormDef.formId,
          mode: inferredMode,
          status: 'COLLECTING',
          pendingField: validated.rejected[0]?.field ?? currentMissing[0] ?? null,
          missingFields: currentMissing,
          collectedValues: baseCollected,
        },
        draftSummary: buildUserFacingSummary(targetFormDef, baseCollected),
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    const prevItemName =
      typeof baseCollected.itemName === 'string'
        ? baseCollected.itemName.trim()
        : typeof params.input.context?.formValues?.itemName === 'string'
          ? String(params.input.context.formValues.itemName).trim()
          : '';
    const prevDescription =
      typeof baseCollected.description === 'string'
        ? baseCollected.description.trim()
        : typeof params.input.context?.formValues?.description === 'string'
          ? String(params.input.context.formValues.description).trim()
          : '';

    for (const upd of validated.accepted) {
      baseCollected[upd.field] = upd.value;
    }
    for (const [vk, vv] of Object.entries(extracted.virtualUpdates)) {
      baseCollected[vk] = vv;
    }

    let syncedDescriptionUpdate: string | null = null;
    if (
      targetFormDef.formId === 'restaurant_food_offer' &&
      validated.accepted.some((u) => u.field === 'itemName')
    ) {
      const nextItemName =
        typeof baseCollected.itemName === 'string'
          ? baseCollected.itemName.trim()
          : '';
      if (
        nextItemName &&
        prevItemName &&
        nextItemName.toLowerCase() !== prevItemName.toLowerCase() &&
        prevDescription
      ) {
        const escapedOld = prevItemName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const oldNameRegex = new RegExp(escapedOld, 'gi');
        if (oldNameRegex.test(prevDescription)) {
          const updatedDesc = prevDescription.replace(oldNameRegex, nextItemName);
          if (updatedDesc.length >= 10) {
            baseCollected.description = updatedDesc;
            syncedDescriptionUpdate = updatedDesc;
          }
        }
      }
    }

    const missingAfter = getMissingEssentialFields(
      targetFormDef,
      baseCollected,
      now,
      timeZone
    );
    const summaryAfter = buildUserFacingSummary(targetFormDef, baseCollected);
    const updatedLastField =
      validated.accepted[validated.accepted.length - 1]?.field ??
      currentDraftSession.lastConfirmedField ??
      null;
    const nextPendingField = missingAfter[0] ?? null;

    const acceptedFieldSet = new Set(validated.accepted.map((u) => u.field));
    if (extracted.virtualUpdates._pickupAddress) acceptedFieldSet.add('pickupAddress');
    const remainingUncertain = (currentDraftSession.uncertainFields ?? []).filter(
      (f) => !acceptedFieldSet.has(f)
    );
    const remainingUncertainValues: Record<string, string> = {};
    for (const f of remainingUncertain) {
      if (currentDraftSession.uncertainValues?.[f]) {
        remainingUncertainValues[f] = currentDraftSession.uncertainValues[f];
      }
    }

    draftForTurn = {
      formId: targetFormDef.formId,
      mode: inferredMode,
      status:
        missingAfter.length === 0 && remainingUncertain.length === 0
          ? 'READY_FOR_CONFIRMATION'
          : 'COLLECTING',
      pendingField: nextPendingField,
      missingFields: missingAfter,
      lastConfirmedField: updatedLastField,
      keptFields: currentDraftSession.keptFields ?? [],
      uncertainFields: remainingUncertain,
      uncertainValues: remainingUncertainValues,
      collectedValues: baseCollected,
    };

    const changedDescriptions: string[] = [];
    if (classified.category === 'UPDATE_FORM') {
      for (const upd of validated.accepted) {
        const label =
          ESSENTIAL_FIELD_LABELS[upd.field]?.[targetLanguage] ??
          targetFormDef.fields.find((f) => f.id === upd.field)?.label ??
          upd.field;
        changedDescriptions.push(`${label} → ${String(upd.value)}`);
      }
      if (extracted.virtualUpdates._preparedAt) {
        changedDescriptions.push(
          `preparation time → ${String(extracted.virtualUpdates._preparedAt)}`
        );
      }
      if (extracted.virtualUpdates._availableUntil) {
        changedDescriptions.push(
          `available until → ${String(extracted.virtualUpdates._availableUntil)}`
        );
      }
      if (extracted.virtualUpdates._pickupAddress) {
        changedDescriptions.push(
          `pickup address → ${String(extracted.virtualUpdates._pickupAddress)}`
        );
      }
    }

    const isLiveFormReadyOrPopulated =
      currentDraftSession.status === 'CONFIRMED_POPULATED' ||
      currentDraftSession.status === 'FORM_READY';

    const shouldApplyLivePatch =
      (classified.category === 'UPDATE_FORM' ||
        ((classified.category === 'CREATE_DONATION' ||
          classified.category === 'FILL_FORM') &&
          params.input.context?.activeFormId === targetFormDef.formId)) &&
      (params.input.context?.activeFormId === targetFormDef.formId ||
        isLiveFormReadyOrPopulated) &&
      (validated.accepted.length > 0 ||
        Boolean(extracted.virtualUpdates._pickupAddress) ||
        Boolean(extracted.virtualUpdates._preparedAt) ||
        Boolean(extracted.virtualUpdates._availableUntil));

    let livePatchUpdates: ValidatedFieldUpdate[] = [];
    if (shouldApplyLivePatch) {
      const candidateUpdates: Array<{
        field: string;
        value: string | number | boolean | null;
      }> = validated.accepted.map((u) => ({ field: u.field, value: u.value }));

      if (targetFormDef.formId === 'donor_direct_offer') {
        const composed = composeDonorDescription(baseCollected);
        const affectsDesc =
          Boolean(extracted.virtualUpdates._pickupAddress) ||
          Boolean(extracted.virtualUpdates._preparedAt) ||
          Boolean(extracted.virtualUpdates._availableUntil) ||
          validated.accepted.some((u) =>
            ['directItemName', 'directQuantity', 'directUnit'].includes(u.field)
          );
        if (composed && affectsDesc) {
          candidateUpdates.push({ field: 'directDescription', value: composed });
        }
      } else if (targetFormDef.formId === 'restaurant_food_offer') {
        if (syncedDescriptionUpdate) {
          candidateUpdates.push({
            field: 'description',
            value: syncedDescriptionUpdate,
          });
        } else if (!prevDescription && !baseCollected.description) {
          const composed = composeRestaurantDescription(baseCollected);
          if (composed) {
            candidateUpdates.push({ field: 'description', value: composed });
          }
        }
      }

      livePatchUpdates = validateProposedFieldUpdates({
        formDef: targetFormDef,
        updates: candidateUpdates,
        allowOverwriteManual: true,
        now,
        timeZone,
        language: targetLanguage,
      }).accepted;
    }

    const updateAck =
      changedDescriptions.length > 0
        ? livePatchUpdates.length > 0
          ? targetLanguage === 'hi'
            ? `फ़ॉर्म में अपडेट भेजा जा रहा है: ${changedDescriptions.join(', ')}।`
            : targetLanguage === 'te'
              ? `ఫారమ్‌లో అప్‌డేట్ పంపబడుతోంది: ${changedDescriptions.join(', ')}.`
              : `Applying to the form: ${changedDescriptions.join(', ')}.`
          : targetLanguage === 'hi'
            ? `ड्राफ़्ट अपडेट किया गया (अभी फ़ॉर्म में लागू नहीं): ${changedDescriptions.join(', ')}।`
            : targetLanguage === 'te'
              ? `డ్రాఫ్ట్ అప్‌డేట్ చేయబడింది (ఇంకా ఫారమ్‌లో నింపలేదు): ${changedDescriptions.join(', ')}.`
              : `Draft updated (pending confirmation before filling the form): ${changedDescriptions.join(', ')}.`
        : undefined;

    if (livePatchUpdates.length > 0) {
      const ms = Math.round(performance.now() - startedAt);
      const nextStatus: DraftSessionState['status'] =
        missingAfter.length === 0 && remainingUncertain.length === 0
          ? isLiveFormReadyOrPopulated ||
            (classified.category !== 'UPDATE_FORM' &&
              params.input.context?.activeFormId === targetFormDef.formId)
            ? 'FORM_READY'
            : 'READY_FOR_CONFIRMATION'
          : 'COLLECTING';
      draftForTurn = {
        formId: targetFormDef.formId,
        mode: inferredMode,
        status: nextStatus,
        pendingField: nextPendingField,
        missingFields: missingAfter,
        lastConfirmedField: updatedLastField,
        keptFields: currentDraftSession.keptFields ?? [],
        uncertainFields: remainingUncertain,
        uncertainValues: remainingUncertainValues,
        collectedValues: baseCollected,
      };

      if (missingAfter.length > 0 && classified.category !== 'UPDATE_FORM') {
        const itemName = String(
          baseCollected.directItemName ?? baseCollected.itemName ?? ''
        ).trim();
        const qtyVal = baseCollected.directQuantity ?? baseCollected.quantity;
        const unitVal = baseCollected.directUnit ?? baseCollected.unit ?? '';
        const qtyLabel = qtyVal ? `${qtyVal} ${unitVal}`.trim() : undefined;
        const followUpMsg = formatMissingFieldsQuestion(
          targetFormDef,
          missingAfter,
          targetLanguage,
          itemName || undefined,
          qtyLabel,
          updateAck
        );
        return finalizeReply({
          message: followUpMsg,
          reply: followUpMsg,
          language: targetLanguage,
          intent: 'collect_form',
          intentCategory: classified.category,
          mode: inferredMode,
          action: 'COLLECT_FORM',
          route: targetFormDef.route,
          formId: targetFormDef.formId,
          fieldUpdates: livePatchUpdates,
          missingFields: missingAfter,
          rejectedFields: [],
          populateConfirmed: true,
          draftSession: draftForTurn,
          draftSummary: summaryAfter,
          provider: 'deterministic',
          timings: { backendProcessMs: ms, totalMs: ms },
        });
      }

      if (
        missingAfter.length === 0 &&
        classified.category !== 'UPDATE_FORM' &&
        params.input.context?.activeFormId === targetFormDef.formId
      ) {
        const fullUpdates = prepareFormPopulationFields(
          targetFormDef,
          baseCollected,
          now,
          timeZone,
          targetLanguage
        );
        const manualSet = new Set(params.input.context?.manuallyEditedFields ?? []);
        const filteredFull = fullUpdates.filter((u) => !manualSet.has(u.field));
        const finalUpdates =
          filteredFull.length > 0 ? filteredFull : livePatchUpdates;
        const completeMsg =
          targetLanguage === 'hi'
            ? 'बहुत बढ़िया! मैंने सभी आवश्यक विवरण फ़ॉर्म में भर दिए हैं। कृपया सबमिट करने से पहले जानकारी की समीक्षा करें।'
            : targetLanguage === 'te'
              ? 'అద్భుతం! అవసరమైన అన్ని వివరాలను ఫారమ్‌లో నింపాను. దయచేసి Submit చేసే ముందు వివరాలు సరిచూసుకోండి.'
              : "Great! I've filled in all the required details. Please review the information in the form carefully and click Submit when ready.";
        return finalizeReply({
          message: completeMsg,
          reply: completeMsg,
          language: targetLanguage,
          intent: 'populate_form',
          intentCategory: classified.category,
          mode: inferredMode,
          action: 'FILL_FORM',
          route: targetFormDef.route,
          formId: targetFormDef.formId,
          fieldUpdates: finalUpdates,
          missingFields: [],
          rejectedFields: [],
          populateConfirmed: true,
          draftSession: {
            formId: targetFormDef.formId,
            mode: inferredMode,
            status: 'FORM_READY',
            pendingField: null,
            missingFields: [],
            lastConfirmedField: updatedLastField,
            keptFields: currentDraftSession.keptFields ?? [],
            collectedValues: baseCollected,
          },
          draftSummary: summaryAfter,
          provider: 'deterministic',
          timings: { backendProcessMs: ms, totalMs: ms },
        });
      }

      const suffix =
        missingAfter.length > 0
          ? ` ${formatMissingFieldsQuestion(
              targetFormDef,
              missingAfter,
              targetLanguage
            )}`
          : '';
      const replyMsg = `${updateAck ?? 'Applied update to form.'}${suffix}`.trim();
      return finalizeReply({
        message: replyMsg,
        reply: replyMsg,
        language: targetLanguage,
        intent: 'update_field',
        intentCategory: 'UPDATE_FORM',
        mode: inferredMode,
        action: 'UPDATE_FIELD',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: livePatchUpdates,
        missingFields: missingAfter,
        rejectedFields: [],
        populateConfirmed: true,
        draftSession: draftForTurn,
        draftSummary: summaryAfter,
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    if (missingAfter.length === 0) {
      const ms = Math.round(performance.now() - startedAt);
      const summaryMsg = formatSummaryMessage(
        targetFormDef,
        summaryAfter,
        targetLanguage,
        updateAck
      );
      return finalizeReply({
        message: summaryMsg,
        reply: summaryMsg,
        language: targetLanguage,
        intent: classified.category === 'UPDATE_FORM' ? 'update_field' : 'confirm_fill',
        intentCategory: classified.category,
        mode: inferredMode,
        action: 'CONFIRM_FILL',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: [],
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: draftForTurn,
        draftSummary: summaryAfter,
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    const hasProgress =
      validated.accepted.length > 0 ||
      Object.keys(extracted.virtualUpdates).length > 0 ||
      classified.category === 'CREATE_DONATION' ||
      (classified.category === 'FILL_FORM' &&
        isCreateOrFillDonationIntent(params.input.message));

    if (!hasProgress && classified.category === 'FILL_FORM') {
      const ms = Math.round(performance.now() - startedAt);
      const reminder = currentMissing[0]
        ? getSingleFieldPromptQuestion(targetFormDef, currentMissing[0], targetLanguage)
        : targetLanguage === 'hi'
          ? 'आपका फ़ॉर्म समीक्षा के लिए तैयार है। कृपया विवरण जांचें या किसी फ़ील्ड में बदलाव बताएं।'
          : targetLanguage === 'te'
            ? 'మీ ఫారమ్ సమీక్షకు సిద్ధంగా ఉంది. ఏదైనా ఫీల్డ్ మార్చాలంటే తెలియజేయండి లేదా Submit చేయండి.'
            : 'Your form is ready for review. Let me know if you want to edit a specific field, or verify and submit it.';
      const clarifyReply =
        currentMissing[0]
          ? targetLanguage === 'hi'
            ? `मुझे उस संदेश में इस फ़ॉर्म फ़ील्ड का स्पष्ट मान नहीं मिला, इसलिए मैंने कोई बदलाव नहीं किया। ${reminder}`
            : targetLanguage === 'te'
              ? `ఆ సందేశంలో ఫారమ్ విలువ స్పష్టంగా లేనందున నేను ఏ ఫీల్డ్‌ను మార్చలేదు. ${reminder}`
              : `I didn't change any form field from that message. ${reminder}`
          : reminder;
      return finalizeReply({
        message: clarifyReply,
        reply: clarifyReply,
        language: targetLanguage,
        intent: 'clarify_pending_field',
        intentCategory: 'GENERAL_QUERY',
        mode: inferredMode,
        action: 'ASK_CLARIFICATION',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: currentMissing,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: {
          ...currentDraftSession,
          formId: targetFormDef.formId,
          mode: inferredMode,
          status: currentMissing.length === 0 ? 'FORM_READY' : 'COLLECTING',
          pendingField: pendingFieldForTurn,
          missingFields: currentMissing,
          collectedValues: baseCollected,
        },
        draftSummary: buildUserFacingSummary(targetFormDef, baseCollected),
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    if (hasProgress) {
      const ms = Math.round(performance.now() - startedAt);
      const itemName = String(
        baseCollected.directItemName ?? baseCollected.itemName ?? ''
      ).trim();
      const qtyVal = baseCollected.directQuantity ?? baseCollected.quantity;
      const unitVal = baseCollected.directUnit ?? baseCollected.unit ?? '';
      const qtyLabel = qtyVal ? `${qtyVal} ${unitVal}`.trim() : undefined;
      const question = formatMissingFieldsQuestion(
        targetFormDef,
        missingAfter,
        targetLanguage,
        itemName || undefined,
        qtyLabel,
        updateAck
      );

      console.info(
        `[Chatbot AI] Form collection fast-path intentCategory=${classified.category} form=${targetFormDef.formId} ms=${ms}`
      );
      return finalizeReply({
        message: question,
        reply: question,
        language: targetLanguage,
        intent:
          classified.category === 'UPDATE_FORM' ? 'update_field' : 'collect_form',
        intentCategory: classified.category,
        mode: inferredMode,
        action:
          classified.category === 'UPDATE_FORM' ? 'UPDATE_FIELD' : 'COLLECT_FORM',
        route: targetFormDef.route,
        formId: targetFormDef.formId,
        fieldUpdates: [],
        missingFields: missingAfter,
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: draftForTurn,
        draftSummary: summaryAfter,
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }
  }

  // STEP 4: DONATION_GUIDANCE, GENERAL_QUERY, or complex form extraction -> Qwen (primary) + Groq (fallback)
  let recognisedGuidance:
    | {
        itemName?: string;
        quantity?: number;
        unit?: string;
        isCookedFood?: boolean;
      }
    | undefined;

  if (classified.category === 'DONATION_GUIDANCE') {
    const guidanceFormId = inferTargetFormIdForRole(
      params.input.message,
      params.role,
      params.input.context?.activeFormId
    );
    const guidanceFormDef = getFormDefinitionForRole(guidanceFormId, params.role);
    if (guidanceFormDef) {
      const extracted = extractEssentialDonationUpdates({
        message: params.input.message,
        formDef: guidanceFormDef,
        currentValues: {},
        missingEssential: [],
        isCollectingFollowUp: false,
        language: targetLanguage,
      });
      const validated = validateProposedFieldUpdates({
        formDef: guidanceFormDef,
        updates: extracted.fieldUpdates,
        allowOverwriteManual: true,
        language: targetLanguage,
      });
      if (validated.accepted.length > 0) {
        const guidedValues: Record<string, unknown> = {
          ...extractSafeProfileDefaults(
            guidanceFormDef,
            params.input.context?.formValues
          ),
        };
        for (const upd of validated.accepted) {
          guidedValues[upd.field] = upd.value;
        }
        for (const [vk, vv] of Object.entries(extracted.virtualUpdates)) {
          guidedValues[vk] = vv;
        }
        const itemName = String(
          guidedValues.directItemName ?? guidedValues.itemName ?? ''
        ).trim();
        const qtyVal = guidedValues.directQuantity ?? guidedValues.quantity;
        const unitVal = String(
          guidedValues.directUnit ?? guidedValues.unit ?? ''
        ).trim();

        recognisedGuidance = {
          itemName: itemName || undefined,
          quantity: typeof qtyVal === 'number' ? qtyVal : undefined,
          unit: unitVal || undefined,
          isCookedFood: guidedValues._isCookedFood === true,
        };

        // Store pending guidance offer ONLY if user does not already have an active form draft
        if (
          currentDraftSession.status === 'IDLE' ||
          currentDraftSession.status === 'GUIDANCE_OFFERED'
        ) {
          draftForTurn = {
            formId: guidanceFormDef.formId,
            sourceIntent: 'DONATION_GUIDANCE',
            mode: 'GUIDED',
            status: 'GUIDANCE_OFFERED',
            collectedValues: guidedValues,
          };
        }
      }
    }
  }

  const systemInstruction = buildCompactSystemInstruction({
    role: params.role,
    targetLanguage,
    intentCategory: classified.category,
    draftSession: draftForTurn,
    mode: inferredMode,
    targetFormDef,
    recognisedGuidance,
    context: params.input.context,
  });

  const recentHistory = isFormIntent
    ? params.input.history.slice(-MAX_LLM_HISTORY_MESSAGES)
    : params.input.history.slice(-2);
  const messages: ChatCompletionMessage[] = [
    { role: 'system', content: systemInstruction },
    ...recentHistory.map((entry) => ({
      role: entry.role,
      content: entry.content,
    })),
    { role: 'user', content: params.input.message },
  ];

  try {
    const completion = await generateCompletionWithFallback({
      messages,
      ollamaTimeoutMs:
        params.ollamaTimeoutMs ?? params.timeoutMs ?? env.OLLAMA_TIMEOUT_MS,
      groqTimeoutMs:
        params.groqTimeoutMs ?? params.timeoutMs ?? env.GROQ_TIMEOUT_MS,
    });

    const totalMs = Math.round(performance.now() - startedAt);
    const providerMs = (completion.ollamaMs ?? 0) + (completion.groqMs ?? 0);
    const timings: ChatbotTimings = {
      backendProcessMs: Math.max(0, totalMs - providerMs),
      ...(completion.ollamaMs !== undefined ? { ollamaMs: completion.ollamaMs } : {}),
      ...(completion.groqMs !== undefined ? { groqMs: completion.groqMs } : {}),
      totalMs,
    };

    const reply = sanitizeAndValidateModelOutput({
      rawText: completion.content,
      role: params.role,
      intentCategory: classified.category,
      context: params.input.context,
      targetLanguage,
      provider: completion.provider,
      draftSession: draftForTurn,
      mode: inferredMode,
      timings,
    });

    // Ensure cooked food guidance always covers eligibility/safety checks and offers to open the form in the user's language
    if (
      classified.category === 'DONATION_GUIDANCE' &&
      recognisedGuidance?.isCookedFood
    ) {
      let enriched = reply.message;
      if (targetLanguage === 'en') {
        const hasSafetyMention = /eligib|safety|fresh|prepar|hygiene|pack/i.test(
          enriched
        );
        const hasOpenOffer = /open|would you like|start/i.test(enriched);
        if (!hasSafetyMention) {
          enriched +=
            ' Cooked food requires eligibility and safety checks such as preparation time, freshness window, and sealed packaging.';
        }
        if (!hasOpenOffer) {
          enriched += ' Would you like me to open the donation form for this?';
        }
      } else if (targetLanguage === 'te') {
        const hasOpenOffer = /తెరవ|ఫారమ్|ఫామ్/i.test(enriched);
        if (!hasOpenOffer) {
          enriched += ' వండిన ఆహారానికి భద్రతా తనిఖీలు అవసరం. నేను ఫారమ్ తెరవాలా?';
        }
      } else if (targetLanguage === 'hi') {
        const hasOpenOffer = /खोल|[फफ़]ॉर्म/i.test(enriched);
        if (!hasOpenOffer) {
          enriched += ' पके हुए भोजन के लिए सुरक्षा जांच आवश्यक है। क्या मैं फ़ॉर्म खोलूँ?';
        }
      }
      reply.message = enriched;
      reply.reply = enriched;
    }

    return finalizeReply(reply);
  } catch (error) {
    // If both LLMs fail during DONATION_GUIDANCE, still provide helpful deterministic guidance
    if (classified.category === 'DONATION_GUIDANCE') {
      const ms = Math.round(performance.now() - startedAt);
      const itemLabel = recognisedGuidance?.itemName
        ? `${recognisedGuidance.quantity ? `${recognisedGuidance.quantity} ${recognisedGuidance.unit ?? ''} ` : ''}${recognisedGuidance.itemName}`
        : 'your items';
      const safetyNote = recognisedGuidance?.isCookedFood
        ? ' Cooked food requires food eligibility and safety checks (preparation time, availability window, and safe packaging).'
        : '';
      const msg =
        targetLanguage === 'hi'
          ? `आप HRIDAYA के माध्यम से ${itemLabel} सीधे किसी सत्यापित संस्था को दान कर सकते हैं।${recognisedGuidance?.isCookedFood ? ' पके हुए भोजन के लिए सुरक्षा और पात्रता जांच आवश्यक है।' : ''} क्या आप चाहते हैं कि मैं दान फ़ॉर्म खोलूँ?`
          : targetLanguage === 'te'
            ? `మీరు HRIDAYA ద్వారా ${itemLabel} ను ధృవీకరించిన సంస్థకు నేరుగా దానం చేయవచ్చు.${recognisedGuidance?.isCookedFood ? ' వండిన ఆహారానికి అర్హత మరియు భద్రతా తనిఖీలు అవసరం.' : ''} నేను విరాళం ఫారమ్ తెరవాలా?`
            : `You can donate ${itemLabel} directly to a verified institution or fulfil an open institutional need on HRIDAYA.${safetyNote} Would you like me to open the donation form?`;

      return finalizeReply({
        message: msg,
        reply: msg,
        language: targetLanguage,
        intent: 'donation_guidance',
        intentCategory: 'DONATION_GUIDANCE',
        mode: draftForTurn.mode,
        action: 'ANSWER',
        route: null,
        formId: draftForTurn.formId,
        fieldUpdates: [],
        missingFields: [],
        rejectedFields: [],
        populateConfirmed: false,
        draftSession: draftForTurn,
        draftSummary: [],
        provider: 'deterministic',
        timings: { backendProcessMs: ms, totalMs: ms },
      });
    }

    if (error instanceof AppError) {
      throw error;
    }
    const isTimeout =
      error instanceof RecoverableProviderError && error.isTimeout;
    throw new AppError(
      FALLBACK_UNAVAILABLE_MESSAGES[targetLanguage],
      isTimeout ? 504 : 503,
      isTimeout ? 'CHATBOT_TIMEOUT' : 'CHATBOT_UNAVAILABLE'
    );
  }
}
