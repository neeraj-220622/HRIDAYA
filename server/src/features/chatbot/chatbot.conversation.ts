import { UserRole } from '../../models/user.model';
import {
  ChatLanguage,
  detectChatLanguage,
  detectExplicitLanguageSwitch,
} from './chatbot.language';
import {
  ChatbotAction,
  getAllowedRoutesForRole,
  PostChatbotMessageInput,
} from './chatbot.validator';
import {
  computeMissingRequiredFields,
  formatFieldDisplayValue,
  FormDefinition,
  FormMetaPayload,
  getFormDefinitionForRole,
  isFieldActive,
  ValidatedFieldUpdate,
  validateProposedFieldUpdates,
} from './chatbot.formRegistry';

export interface LocalChatbotReply {
  reply: string;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ValidatedFieldUpdate[];
  missingFields: string[];
  rejectedFields: Array<{ field: string; reason: string }>;
  reviewSummary?: string[];
  language: ChatLanguage;
  providerUsage: { provider: 'local'; promptTokens: 0; completionTokens: 0 };
}

const NAV_VERB_PATTERN =
  /\b(open|go\s+to|go|take\s+me|navigate|show|view|find|browse|visit|open\s+cheyyi|open\s+cheyandi|teesukellu|teeskellu|tisukellu|chupinchu|chupettu|vellu|vellandi|teruvu|teravandi|dikhao|kholo|le\s+chalo|chalo)\b|(?:తీసుకుని\s*వెళ్ళు|తీసుకెళ్ళు|తీసుకెళ్లు|వెళ్ళు|వెళ్లు|ఓపెన్\s*చేయి|ఓపెన్\s*చేయండి|చూపించు|చూపెట్టు|తెరవ|తెరువు|చూడ|देखो|दिखाओ|खोलो|ले\s*चलो|जाओ)/i;

function isNavigationIntent(message: string): boolean {
  if (NAV_VERB_PATTERN.test(message)) return true;
  // Direct Telugu / Hindi / Translit destination noun phrases like "నా డొనేషన్స్", "గివింగ్ ట్యాబ్", "giving tab ki"
  return /\b(giving\s+tab|my\s+donations|donation\s+history|nearby\s+institutions|help\s+and\s+support|help\s*&\s*support|my\s+notifications|notifications)\b|(?:గివింగ్|నా\s+డొనేషన్స్|డొనేషన్\s+హిస్టరీ|నా\s+ప్రొఫైల్|నా\s+విరాళాలు|దగ్గరలో\s+ఉన్న\s+సంస్థ|సమీప\s+సంస్థ|డొనేషన్\s+ఫారం|దానం\s+ఫారం|నోటిఫికేషన్|హెల్ప్\s*(?:&|మరియు|అండ్)?\s*సపోర్ట్|సపోర్ట్|मेरे\s+दान|मदद\s+और\s+सपोर्ट)/i.test(
    message
  );
}

function isNotificationQuery(message: string): boolean {
  return /\b(notifications?|alerts?)\b|(?:నోటిఫికేషన్|నోటిఫికేషన్స్|నోటిఫికేషన్లు|సూచనలు|नोटिफिकेशन|नोटिफ़िकेशन|सूचना)/i.test(
    message
  );
}

function isHelpSupportDestinationQuery(message: string): boolean {
  return /\b(help\s*&\s*support|help\s+and\s+support|contact\s+support|support\s+ticket|support\s+page|support\s+section|get\s+support|open\s+support|open\s+help|need\s+support|customer\s+support)\b|(?:హెల్ప్\s*(?:&|మరియు|అండ్)?\s*సపోర్ట్|సపోర్ట్\s*(?:పేజీ|విభాగం|ఓపెన్|చూపించు|కు|కి|సెక్షన్)?|సహాయం\s+కోసం\s+సంప్రదించ|सपोर्ट|मदद\s+और\s+सपोर्ट)/i.test(
    message
  );
}

function resolveRoleRouteFromMessage(
  role: UserRole,
  message: string
): string | null {
  const isDonorLike = role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE';

  // Prevent accidental cross-role navigation when donor mentions institution/restaurant/admin pages
  if (
    isDonorLike &&
    (/\b(admin|field\s+officer|verification\s+officer)\b/i.test(message) ||
      /\b(institution|restaurant)\s+(dashboard|donations|requests|offers)\b/i.test(
        message
      ) ||
      (/\b(create|open|new)\s+(a\s+)?(need|request|food\s+offer|offer)\b/i.test(
        message
      ) &&
        !/donation|donate|nearby/i.test(message)))
  ) {
    return null;
  }

  // Help & Support opens real HelpSupportPanel inside Profile for each role
  if (isHelpSupportDestinationQuery(message)) {
    if (isDonorLike) return '/donor?tab=profile&panel=help';
    if (role === 'INSTITUTION_REPRESENTATIVE') {
      return '/institution/profile?section=support';
    }
    if (role === 'RESTAURANT_REPRESENTATIVE') {
      return '/restaurant/profile?section=help';
    }
  }

  // Nearby Verified Institutions
  if (
    isDonorLike &&
    (/\b(nearby|near\s+me|nearest)\b.*\b(institutions?|homes?|orphanages?|old[\s-]?age\s+homes?)\b|\b(nearby\s+institutions)\b/i.test(
      message
    ) ||
      /(?:దగ్గరలో|దగ్గర|సమీప).*(?:సంస్థ|హోమ్|ఆశ్రమ)|(?:daggara|daggarlo|samipamlo).*(?:samstha|institution|home)/i.test(
        message
      ))
  ) {
    return '/donor?tab=explore&view=nearby';
  }

  // Giving / My Donations / Donation History
  if (
    /\b(giving(\s+tab)?|my\s+donations?|donation\s+history|giving\s+history|track\s+(?:my\s+)?donations?)\b|(?:గివింగ్(?:\s+ట్యాబ్)?|నా\s+డొనేషన్స్|డొనేషన్\s+హిస్టరీ|డొనేషన్స్\s+చూపించు|నా\s+విరాళాలు|విరాళాల\s+చరిత్ర|मेरे\s+दान|दान\s+इतिहास)/i.test(
      message
    )
  ) {
    if (isDonorLike) return '/donor?tab=giving';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/donations';
    if (role === 'RESTAURANT_REPRESENTATIVE') {
      return /\b(history|past|previous)\b|హిస్టరీ|చరిత్ర|इतिहास/i.test(message)
        ? '/restaurant/history'
        : '/restaurant/donations';
    }
  }

  if (!isNavigationIntent(message)) {
    return null;
  }

  // Notification preferences settings vs opening notification bell
  if (
    /\b(notification\s+preferences|notification\s+settings)\b/i.test(message)
  ) {
    if (isDonorLike) return '/donor?tab=profile&panel=preferences';
    if (role === 'INSTITUTION_REPRESENTATIVE') {
      return '/institution/profile?section=preferences';
    }
  }

  // Profile
  if (/\b(profile|my\s+profile)\b|(?:ప్రొఫైల్|నా\s+ప్రొఫైల్|प्रोफ़ाइल|प्रोफाइल)/i.test(message)) {
    if (isDonorLike) return '/donor?tab=profile';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/profile';
    if (role === 'RESTAURANT_REPRESENTATIVE') return '/restaurant/profile';
  }

  // Community tab
  if (
    isDonorLike &&
    /\b(community(\s+tab)?|my\s+communit(?:y|ies)|drives?)\b|(?:కమ్యూనిటీ(?:\s+ట్యాబ్)?|డ్రైవ్)/i.test(
      message
    )
  ) {
    return '/donor?tab=community';
  }

  // Donor Donation form
  if (
    isDonorLike &&
    (/\b(donate|donation\s+form|direct\s+donation|give\s+items|make\s+a?\s*donation)\b/i.test(
      message
    ) ||
      /(?:డొనేషన్\s+ఫారం|దానం\s+ఫారం|దానం\s+తెరవ|విరాళం\s+ఫారం|दान\s+खोल)/i.test(
        message
      ))
  ) {
    return '/donor?action=donate';
  }

  // Explore needs
  if (
    /\b(explore|needs|find\s+needs|browse\s+needs)\b|(?:ఎక్స్‌ప్లోర్|ఎక్స్ప్లోర్|అవసరాలు\s+చూడ|అవసరాలు|ज़रूरतें\s+देख)/i.test(
      message
    )
  ) {
    if (isDonorLike) return '/donor?tab=explore';
    if (role === 'RESTAURANT_REPRESENTATIVE') return '/restaurant/explore';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/requests';
  }

  // Donor Home
  if (
    isDonorLike &&
    /\b(home|dashboard|main\s+page)\b|(?:హోమ్|డాష్‌బోర్డ్|डैशबोर्ड|होम)/i.test(
      message
    )
  ) {
    return '/donor';
  }

  // Institution-specific destinations
  if (role === 'INSTITUTION_REPRESENTATIVE') {
    if (
      /\b(create|open|go\s+to|new)\b.*\b(need|request|requirement)\b|(?:అవసరం\s+సృష్టించ|కొత్త\s+అవసరం|नई\s+मांग)/i.test(
        message
      )
    ) {
      return '/institution/requests/new';
    }
    if (/\b(incoming\s+donations|contributions|donations)\b|(?:విరాళాలు|योगदान)/i.test(message)) {
      return '/institution/donations';
    }
    if (/\b(food\s+offers|offers)\b|(?:ఆహార\s+ఆఫర్)/i.test(message)) {
      return '/institution/offers';
    }
    if (/\b(history|past)\b|(?:హిస్టరీ|చరిత్ర|इतिहास)/i.test(message)) {
      return '/institution/history';
    }
    if (/\b(requests|needs)\b|(?:అవసరాలు)/i.test(message)) {
      return '/institution/requests';
    }
    if (/\b(dashboard|home)\b/i.test(message)) {
      return '/institution/dashboard';
    }
  }

  // Restaurant-specific destinations
  if (role === 'RESTAURANT_REPRESENTATIVE') {
    if (
      /\b(create|open|go\s+to|new)\b.*\b(food\s+)?offer\b|(?:ఆహార\s+ఆఫర్|కొత్త\s+ఆఫర్|खाद्य\s+ऑफर)/i.test(
        message
      ) ||
      /\b(food\s+offers|offers)\b/i.test(message)
    ) {
      return '/restaurant/offers/new';
    }
    if (/\b(updates?|alerts?)\b/i.test(message)) {
      return '/restaurant/updates';
    }
    if (/\b(restaurant\s+donations|received\s+donations|donations|my\s+offers)\b|(?:రెస్టారెంట్\s+విరాళాలు)/i.test(message)) {
      return '/restaurant/donations';
    }
    if (/\b(history|past)\b|(?:హిస్టరీ|చరిత్ర)/i.test(message)) {
      return '/restaurant/history';
    }
    if (/\b(search)\b/i.test(message)) {
      return '/restaurant/search';
    }
    if (/\b(dashboard|home)\b/i.test(message)) {
      return '/restaurant';
    }
  }

  return null;
}

function localText(
  language: ChatLanguage,
  kind:
    | 'greeting'
    | 'thanks'
    | 'help'
    | 'cancel'
    | 'next'
    | 'back'
    | 'repeat'
    | 'ambiguous'
    | 'navigate'
    | 'support_navigate'
    | 'notifications'
    | 'switch',
  route?: string
): string {
  const texts: Record<ChatLanguage, Partial<Record<typeof kind, string>>> = {
    en: {
      greeting:
        'Hello! I can help you navigate HRIDAYA, open notifications or Help & Support, or fill forms step by step.',
      thanks: "You're welcome. Let me know if you need anything else.",
      help:
        'I can navigate to approved HRIDAYA pages, fill and validate form controls, show notifications, or open Help & Support under your Profile where FAQs and support tickets live.',
      support_navigate:
        'Opening Help & Support inside your Profile. You can view FAQs and submit a support ticket directly from that panel.',
      notifications:
        'HRIDAYA shows live updates from the Notification Bell in the top header (there is no separate standalone notifications page). Opening your Notifications panel now.',
      cancel:
        'The chatbot form session is cancelled. Your visible form values remain untouched and nothing was submitted.',
      next: 'Tell me the next detail you want to fill, or answer the current form prompt.',
      back: 'You can change any field anytime by naming it and its new value.',
      repeat:
        'Tell me which field or step you want to review, or continue with the next missing field.',
      ambiguous:
        'Which language would you prefer: English, Telugu, or Hindi?',
      navigate: `Opening ${route ?? 'the approved page'}.`,
      switch: 'Language preference updated.',
    },
    te: {
      greeting:
        'నమస్కారం! HRIDAYA లోని పేజీలకు వెళ్లడంలో, నోటిఫికేషన్లు లేదా హెల్ప్ & సపోర్ట్ తెరవడంలో, ఫారమ్‌లు నింపడంలో నేను సహాయం చేస్తాను.',
      thanks: 'ధన్యవాదాలు! ఇంకా ఏదైనా సహాయం కావాలంటే చెప్పండి.',
      help:
        'ఆమోదించిన పేజీలకు వెళ్లడం, ఫారమ్ ఫీల్డ్‌లు నింపడం, నోటిఫికేషన్లు చూపించడం మరియు మీ ప్రొఫైల్‌లోని హెల్ప్ & సపోర్ట్ టికెట్ ప్యానెల్ తెరవడం చేయగలను.',
      support_navigate:
        'మీ ప్రొఫైల్‌లోని హెల్ప్ & సపోర్ట్ విభాగాన్ని తెరుస్తున్నాను. అక్కడ మీరు FAQలు చూడవచ్చు మరియు సపోర్ట్ టికెట్ పంపవచ్చు.',
      notifications:
        'HRIDAYA లో ప్రత్యేక నోటిఫికేషన్ పేజీ లేదు; పై నావిగేషన్ బార్‌లోని బెల్ ఐకాన్ ద్వారా నోటిఫికేషన్లు కనిపిస్తాయి. ఇప్పుడు మీ నోటిఫికేషన్ల ప్యానెల్ తెరుస్తున్నాను.',
      cancel:
        'చాట్‌బాట్ ఫారమ్ సెషన్ రద్దు చేయబడింది. ఫారమ్ సమర్పించబడలేదు.',
      next: 'తదుపరి వివరాన్ని చెప్పండి లేదా ప్రస్తుత ప్రశ్నకు సమాధానం ఇవ్వండి.',
      back: 'ఏ ఫీల్డ్‌నైనా మార్చడానికి ఫీల్డ్ పేరు మరియు కొత్త విలువ చెప్పండి.',
      repeat: 'ప్రస్తుతం ఏ ఫీల్డ్ కావాలో చెప్పండి లేదా ఫారమ్‌ను రివ్యూ చేయండి.',
      ambiguous: 'మీకు ఏ భాష కావాలి: ఇంగ్లీష్, తెలుగు లేదా హిందీ?',
      navigate: `ఆమోదించిన పేజీని తెరుస్తున్నాను: ${route ?? ''}.`,
      switch: 'భాష తెలుగులోకి మార్చబడింది.',
    },
    hi: {
      greeting:
        'नमस्ते! मैं HRIDAYA पेज खोलने, नोटिफिकेशन या हेल्प एंड सपोर्ट दिखाने और फ़ॉर्म भरने में मदद कर सकता हूँ।',
      thanks: 'आपका स्वागत है। और मदद चाहिए तो बताइए।',
      help:
        'मैं स्वीकृत पेज खोल सकता हूँ, फ़ॉर्म भर सकता हूँ, नोटिफिकेशन दिखा सकता हूँ और प्रोफ़ाइल में हेल्प एंड सपोर्ट टिकट सेक्शन खोल सकता हूँ।',
      support_navigate:
        'आपकी प्रोफ़ाइल में हेल्प एंड सपोर्ट सेक्शन खोल रहा हूँ। आप वहाँ से FAQ देख सकते हैं और सपोर्ट टिकट भेज सकते हैं।',
      notifications:
        'HRIDAYA में अलग नोटिफिकेशन पेज नहीं है; ऊपर हेडर में बेल आइकन से लाइव नोटिफिकेशन दिखते हैं। अब आपका नोटिफिकेशन पैनल खोल रहा हूँ।',
      cancel: 'चैटबॉट फ़ॉर्म सत्र रद्द है। फ़ॉर्म जमा नहीं हुआ है।',
      next: 'अगली जानकारी बताइए या मौजूदा सवाल का जवाब दीजिए।',
      back: 'किसी भी फ़ील्ड को बदलने के लिए उसका नाम और नया मान बताइए।',
      repeat: 'आप किस फ़ील्ड को देखना या बदलना चाहते हैं, बताइए।',
      ambiguous: 'आप कौन सी भाषा पसंद करेंगे: अंग्रेज़ी, तेलुगु या हिंदी?',
      navigate: `स्वीकृत पेज खोल रहा हूँ: ${route ?? ''}।`,
      switch: 'भाषा हिंदी में बदल दी गई है।',
    },
  };
  return texts[language][kind] ?? texts.en[kind] ?? '';
}

export function handleLocalChatCommand(params: {
  role: UserRole;
  input: PostChatbotMessageInput;
}): LocalChatbotReply | null {
  const message = params.input.message.trim();
  const detected = detectChatLanguage(message, params.input.language);
  const switchedLanguage = detectExplicitLanguageSwitch(message);
  const language =
    switchedLanguage ?? detected.language ?? params.input.language ?? 'en';
  const normalized = message.toLowerCase().replace(/[.!?।]+$/g, '').trim();

  let action: ChatbotAction = 'ANSWER';
  let route: string | null = null;
  let kind: Parameters<typeof localText>[1] | null = null;

  if (switchedLanguage) {
    kind = 'switch';
  } else if (
    /^(hi|hello|hey|namaste|namaskaram|నమస్కారం|नमस्ते)$/.test(normalized)
  ) {
    kind = 'greeting';
  } else if (
    /^(thanks?|thank you|ధన్యవాదాలు|धन्यवाद)$/.test(normalized)
  ) {
    kind = 'thanks';
  } else if (
    /^(cancel|stop|రద్దు|रद्द)$/.test(normalized) ||
    /\b(cancel\s+(?:this\s+)?(?:form|autofill|submission))\b/i.test(normalized)
  ) {
    action = 'CANCEL_ACTION';
    kind = 'cancel';
  } else if (/^(next|continue|తదుపరి|आगे)$/.test(normalized)) {
    kind = 'next';
  } else if (/^(back|previous|వెనుకకు|पीछे)$/.test(normalized)) {
    kind = 'back';
  } else if (/^(repeat|say that again|మళ్లీ చెప్పు|दोहराएं)$/.test(normalized)) {
    kind = 'repeat';
  } else if (isNotificationQuery(message)) {
    action = 'OPEN_NOTIFICATIONS';
    kind = 'notifications';
  } else if (
    /^(help|what can you do|సహాయం|मदद)$/.test(normalized)
  ) {
    action = 'SHOW_HELP';
    kind = 'help';
  } else {
    const resolvedRoute = resolveRoleRouteFromMessage(params.role, message);
    if (resolvedRoute && getAllowedRoutesForRole(params.role).includes(resolvedRoute)) {
      action = 'NAVIGATE';
      route = resolvedRoute;
      kind = isHelpSupportDestinationQuery(message)
        ? 'support_navigate'
        : 'navigate';
    } else if (detected.ambiguous) {
      action = 'ASK_CLARIFICATION';
      kind = 'ambiguous';
    }
  }

  if (!kind) return null;

  let reply = localText(language, kind, route ?? undefined);
  if (kind === 'switch') {
    reply =
      language === 'te'
        ? 'భాష తెలుగులోకి మార్చబడింది.'
        : language === 'hi'
          ? 'भाषा हिंदी में बदल दी गई है।'
          : 'Language preference updated to English.';
  }

  const activeForm = params.input.context?.conversationFormActive
    ? getFormDefinitionForRole(params.input.context.activeFormId, params.role)
    : null;
  if ((kind === 'next' || kind === 'repeat') && activeForm) {
    const missing = computeMissingRequiredFields(
      activeForm,
      params.input.context?.formValues ?? {},
      params.input.context?.formMeta as FormMetaPayload | undefined
    );
    const field = activeForm.fields.find((item) => missing.includes(item.id));
    if (field) {
      reply =
        language === 'te'
          ? `తదుపరి, ${field.label} చెప్పండి.`
          : language === 'hi'
            ? `अगला, ${field.label} बताइए।`
            : `Please provide the ${field.label.toLowerCase()}.`;
    }
  }

  return {
    reply,
    action:
      activeForm && (kind === 'next' || kind === 'repeat') ? 'FILL_FORM' : action,
    route,
    formId:
      activeForm && (kind === 'next' || kind === 'repeat')
        ? activeForm.formId
        : null,
    fieldUpdates: [],
    missingFields: [],
    rejectedFields: [],
    language,
    providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
  };
}

function buildReviewSummary(
  form: FormDefinition,
  values: Record<string, unknown>,
  formMeta?: FormMetaPayload
): string[] {
  return form.fields
    .filter(
      (field) =>
        isFieldActive(field, values) &&
        field.type !== 'file' &&
        values[field.id] !== undefined &&
        values[field.id] !== null &&
        values[field.id] !== ''
    )
    .map(
      (field) =>
        `${field.label}: ${formatFieldDisplayValue(
          field,
          values[field.id],
          formMeta
        )}`
    );
}

function mapLocalizedUnit(
  rawUnit: string,
  validOptions: readonly string[]
): string | undefined {
  const norm = rawUnit.toLowerCase().trim();
  const candidates: string[] = [];
  if (/^(kg|kgs|kilogram|kilograms|kilo|కేజీలు|కేజీ|కిలో|किलो)$/i.test(norm)) {
    candidates.push('kg', 'Kg');
  } else if (/^(l|litre|litres|liter|liters|లీటర్లు|లీటర్|लीटर)$/i.test(norm)) {
    candidates.push('litres');
  } else if (/^(meal|meals|భోజనాలు|మీల్స్)$/i.test(norm)) {
    candidates.push('meals', 'Meals');
  } else if (/^(pack|packs|packet|packets|ప్యాకెట్లు|पैकेट)$/i.test(norm)) {
    candidates.push('packets', 'Packs');
  } else if (/^(piece|pieces|pcs|పీసులు)$/i.test(norm)) {
    candidates.push('pieces');
  } else if (/^(box|boxes)$/i.test(norm)) {
    candidates.push('boxes');
  } else if (/^(set|sets)$/i.test(norm)) {
    candidates.push('sets');
  } else if (/^(kit|kits)$/i.test(norm)) {
    candidates.push('kits');
  } else if (/^(unit|units)$/i.test(norm)) {
    candidates.push('units');
  }
  return candidates.find((cand) => validOptions.includes(cand));
}

function localizedReplyPrefix(language: ChatLanguage, enText: string, teText: string, hiText: string): string {
  return language === 'te' ? teText : language === 'hi' ? hiText : enText;
}

export function handleCurrentFormAnswer(params: {
  role: UserRole;
  input: PostChatbotMessageInput;
}): LocalChatbotReply | null {
  const context = params.input.context;
  const activeFormId = context?.activeFormId ?? null;
  const form = getFormDefinitionForRole(activeFormId, params.role);
  const language =
    detectChatLanguage(params.input.message, params.input.language).language ??
    params.input.language ??
    'en';
  const answer = params.input.message.trim();
  const formMeta = context?.formMeta as FormMetaPayload | undefined;

  // Handle submission requests cleanly even before checking individual field answers
  const isSubmitConfirmPhrase =
    Boolean(context?.pendingSubmissionReview) &&
    /^(?:yes|confirm|confirm\s+submit|proceed|submit\s+now|yes,?\s+submit|go\s+ahead|అవును|సమర్పించు|అవును\s+సమర్పించు|हाँ|सबमिट\s+करें|हाँ\s+सबमिट\s+करें)$/i.test(
      answer.replace(/[.!?।]+$/g, '')
    );

  const isHowToQuestion = /^\s*(?:how\s+(?:do|can|to)|what\s+is|why|where|when)\b/i.test(answer);
  const isSubmitRequestPhrase =
    !isHowToQuestion &&
    /\b(?:(?:can|could|would)\s+you\s+|please\s+)?(?:submit|publish\s+(?:this|my|the)|save\s+draft|confirm\s+donation|send\s+donation)\b|(?:సమర్పించు|సబ్మిట్\s+చేయ|పబ్లిష్\s+చేయ|सबमिट\s+कर|जमा\s+कर)/i.test(
      answer
    ) &&
    !/\b(don'?t\s+submit|do\s+not\s+submit|cancel|never\s+submit|did\s+i\s+submit|how\s+to\s+submit)\b/i.test(
      answer
    );

  if (isSubmitConfirmPhrase || isSubmitRequestPhrase) {
    if (!form || !context?.activeFormMounted) {
      const donorForm = getFormsRouteForRole(params.role);
      return {
        reply: localizedReplyPrefix(
          language,
          'Please open the form first so I can validate your live entries and prepare the review summary before submitting.',
          'దయచేసి ముందు ఫారమ్‌ను తెరవండి. అప్పుడు నేను వివరాలను తనిఖీ చేసి సమర్పించడానికి ముందు సారాంశాన్ని చూపించగలను.',
          'कृपया पहले फ़ॉर्म खोलें ताकि मैं विवरण जांच कर सबमिट से पहले समीक्षा दिखा सकूँ।'
        ),
        action: donorForm ? 'NAVIGATE' : 'ANSWER',
        route: donorForm,
        formId: null,
        fieldUpdates: [],
        missingFields: [],
        rejectedFields: [],
        language,
        providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
      };
    }

    const values = { ...(context.formValues ?? {}) };
    const missing = computeMissingRequiredFields(form, values, formMeta);
    const summary = buildReviewSummary(form, values, formMeta);

    if (missing.length > 0) {
      const missingLabels = missing
        .map((id) => form.fields.find((f) => f.id === id)?.label ?? id)
        .join(', ');
      return {
        reply: localizedReplyPrefix(
          language,
          `The form is not ready to submit yet. Missing or invalid required fields: ${missingLabels}.`,
          `ఫారమ్ ఇంకా సమర్పించడానికి సిద్ధంగా లేదు. అవసరమైన వివరాలు లేవు లేదా తప్పుగా ఉన్నాయి: ${missingLabels}.`,
          `फ़ॉर्म अभी सबमिट के लिए तैयार नहीं है। ये ज़रूरी फ़ील्ड अधूरे या अमान्य हैं: ${missingLabels}।`
        ),
        action: 'REVIEW_FORM',
        route: null,
        formId: form.formId,
        fieldUpdates: [],
        missingFields: missing,
        rejectedFields: [],
        reviewSummary: summary,
        language,
        providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
      };
    }

    if (isSubmitConfirmPhrase) {
      return {
        reply: localizedReplyPrefix(
          language,
          'Submitting your validated form to the HRIDAYA server now…',
          'ధృవీకరించిన మీ ఫారమ్‌ను ఇప్పుడు HRIDAYA సర్వర్‌కు సమర్పిస్తున్నాను…',
          'आपका मान्य फ़ॉर्म अभी HRIDAYA सर्वर पर सबमिट किया जा रहा है…'
        ),
        action: 'CONFIRM_SUBMIT',
        route: null,
        formId: form.formId,
        fieldUpdates: [],
        missingFields: [],
        rejectedFields: [],
        reviewSummary: summary,
        language,
        providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
      };
    }

    return {
      reply: localizedReplyPrefix(
        language,
        'Please review the final details below and confirm if you want me to submit this now.',
        'దయచేసి క్రింది తుది వివరాలను పరిశీలించి, ఇప్పుడు సమర్పించాలా అని నిర్ధారించండి.',
        'कृपया नीचे दिए गए अंतिम विवरण देखें और पुष्टि करें कि क्या मैं अभी सबमिट करूँ।'
      ),
      action: 'REQUEST_SUBMIT',
      route: null,
      formId: form.formId,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      reviewSummary: summary,
      language,
      providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
    };
  }

  if (!form) return null;

  const isMountedOrActive = Boolean(
    context?.activeFormMounted || context?.conversationFormActive
  );
  if (!isMountedOrActive) return null;

  const values = { ...(context?.formValues ?? {}) };

  // Review form locally
  if (
    /\b(review\s+(?:the\s+)?form|show\s+(?:the\s+)?summary|what\s+is\s+filled|check\s+missing)\b|(?:ఫారమ్\s+రివ్యూ|సారాంశం\s+చూపించు|సमीक्षा)/i.test(
      answer
    )
  ) {
    const missing = computeMissingRequiredFields(form, values, formMeta);
    const summary = buildReviewSummary(form, values, formMeta);
    const nextField = form.fields.find((f) => missing.includes(f.id));
    const reply =
      missing.length === 0
        ? localizedReplyPrefix(
            language,
            'All required fields are complete. Here is your current form review summary.',
            'అవసరమైన అన్ని వివరాలు పూర్తయ్యాయి. ప్రస్తుత ఫారమ్ సారాంశం ఇది.',
            'सभी ज़रूरी फ़ील्ड भरे जा चुके हैं। वर्तमान फ़ॉर्म सारांश यह है।'
          )
        : localizedReplyPrefix(
            language,
            `Current form summary below. Next required field: ${nextField?.label ?? missing[0]}.`,
            `ప్రస్తుత ఫారమ్ సారాంశం ఇది. తదుపరి అవసరమైన వివరం: ${nextField?.label ?? missing[0]}.`,
            `वर्तमान फ़ॉर्म सारांश नीचे है। अगला ज़रूरी फ़ील्ड: ${nextField?.label ?? missing[0]}।`
          );
    return {
      reply,
      action: missing.length === 0 ? 'FORM_READY' : 'REVIEW_FORM',
      route: null,
      formId: form.formId,
      fieldUpdates: [],
      missingFields: missing,
      rejectedFields: [],
      reviewSummary: summary,
      language,
      providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
    };
  }

  // Multi-item management on institution_create_need
  if (form.formId === 'institution_create_need') {
    if (
      /\b(add\s+(?:another\s+)?item|add\s+row)\b|(?:కొత్త\s+వస్తువు\s+చేర్చు|మరో\s+ఐటెమ్\s+యాడ్)/i.test(
        answer
      )
    ) {
      return {
        reply: localizedReplyPrefix(
          language,
          'Added another item row in your request form.',
          'మీ అవసరాల ఫారమ్‌లో మరో ఐటెమ్ వరుసను జోడించాను.',
          'आपके आवश्यकता फ़ॉर्म में एक और आइटम पंक्ति जोड़ दी गई है।'
        ),
        action: 'ADD_FORM_ITEM',
        route: null,
        formId: form.formId,
        fieldUpdates: [],
        missingFields: computeMissingRequiredFields(form, values, formMeta),
        rejectedFields: [],
        language,
        providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
      };
    }
    if (
      /\b(remove\s+(?:the\s+)?(?:last\s+)?item|delete\s+item)\b/i.test(answer)
    ) {
      return {
        reply: localizedReplyPrefix(
          language,
          'Removed the last unfulfilled item row from the request form.',
          'అవసరాల ఫారమ్ నుండి చివరి ఐటెమ్ వరుసను తొలగించాను.',
          'आवश्यकता फ़ॉर्म से अंतिम आइटम पंक्ति हटा दी गई है।'
        ),
        action: 'REMOVE_FORM_ITEM',
        route: null,
        formId: form.formId,
        fieldUpdates: [],
        missingFields: computeMissingRequiredFields(form, values, formMeta),
        rejectedFields: [],
        language,
        providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
      };
    }
  }

  // Direct Contribution Type ("Contribute as" Individual / Community) on donor_direct_offer
  if (form.formId === 'donor_direct_offer') {
    const wantsCommunity =
      /\b(contribute\s+(?:as\s+)?community|select\s+community|choose\s+community|donor\s+type\s+(?:to\s+)?community|change\s+(?:it\s+|contribution\s+|donor\s+type\s+)?(?:to\s+)?community|on\s+behalf\s+of\s+(?:my\s+|our\s+)?(?:apartment\s+)?community|community\s+ga\s+(?:change|marchu|marcu|pettu)|as\s+a?\s*community)\b|(?:కమ్యూనిటీ(?:\s+గా)?\s*(?:మార్చు|ఎంచుకో|చేయి|లో|కి)|సमुदाय\s+(?:चुनें|करें))/i.test(
        answer
      );
    const wantsIndividual =
      /\b(contribute\s+(?:as\s+)?individual|select\s+individual|choose\s+individual|donor\s+type\s+(?:to\s+)?individual|change\s+(?:it\s+|contribution\s+|donor\s+type\s+)?(?:to\s+)?individual|personal\s+contribution|individual\s+ga\s+(?:change|marchu|pettu)|as\s+an?\s*individual)\b|(?:ఇండివిజువల్(?:\s+గా)?\s*(?:మార్చు|ఎంచుకో|చేయి)|వ్యక్తిగతంగా|व्यक्तिगत\s+(?:चुनें|करें))/i.test(
        answer
      );

    if (wantsCommunity || wantsIndividual) {
      const targetValue = wantsCommunity ? 'COMMUNITY' : 'INDIVIDUAL';
      const validation = validateProposedFieldUpdates({
        formDef: form,
        updates: [{ field: 'contributionType', value: targetValue }],
        allowOverwriteManual: true,
        formMeta,
      });
      if (validation.rejected.length > 0) {
        return {
          reply: validation.rejected[0].reason,
          action: 'UPDATE_FIELD',
          route: null,
          formId: form.formId,
          fieldUpdates: [],
          missingFields: computeMissingRequiredFields(form, values, formMeta),
          rejectedFields: validation.rejected,
          language,
          providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
        };
      }

      const acceptedUpdates: ValidatedFieldUpdate[] = [...validation.accepted];
      if (targetValue === 'COMMUNITY') {
        const commOptions = formMeta?.dynamicOptions?.communities ?? [];
        const matchedComm = commOptions.find((opt) =>
          answer.toLowerCase().includes(opt.label.toLowerCase())
        );
        if (matchedComm) {
          acceptedUpdates.push({
            field: 'selectedCommunityId',
            value: matchedComm.value,
          });
        } else if (!values.selectedCommunityId && commOptions.length === 1) {
          acceptedUpdates.push({
            field: 'selectedCommunityId',
            value: commOptions[0].value,
          });
        }
      }

      const updatedValues = { ...values };
      for (const upd of acceptedUpdates) updatedValues[upd.field] = upd.value;
      const missingAfter = computeMissingRequiredFields(
        form,
        updatedValues,
        formMeta
      );

      const labelText = targetValue === 'COMMUNITY' ? 'Community' : 'Individual';
      let reply = localizedReplyPrefix(
        language,
        `Updated "Contribute as" to ${labelText}.`,
        `"విరాళం ఇచ్చే విధానం (Contribute as)" ను ${targetValue === 'COMMUNITY' ? 'కమ్యూనిటీ (Community)' : 'ఇండివిజువల్ (Individual)'} గా మార్చాను.`,
        `"योगदान प्रकार (Contribute as)" को ${targetValue === 'COMMUNITY' ? 'Community' : 'Individual'} में बदल दिया गया है।`
      );
      if (
        targetValue === 'COMMUNITY' &&
        missingAfter.includes('selectedCommunityId')
      ) {
        reply += localizedReplyPrefix(
          language,
          ' Please select your active community from the dropdown.',
          ' దయచేసి మీ యాక్టివ్ కమ్యూనిటీని ఎంచుకోండి.',
          ' कृपया अपना सक्रिय समुदाय चुनें।'
        );
      }

      return {
        reply,
        action: 'UPDATE_FIELD',
        route: null,
        formId: form.formId,
        fieldUpdates: acceptedUpdates,
        missingFields: missingAfter,
        rejectedFields: [],
        language,
        providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
      };
    }
  }

  // Multilingual Quantity (+ optional Unit) modification across EN / TE / HI / Translit
  const quantityCorrection =
    answer.match(
      /^(?:please\s+)?(?:change|set|update|modify|make)\s+(?:the\s+)?quantity\s+(?:to\s+)?(\d+(?:\.\d+)?)\s*([a-zA-Z\u0C00-\u0C7F\u0900-\u097F]+)?\s*$/i
    ) ??
    answer.match(
      /^(?:quantity|క్వాంటిటీ|పరిమాణం|మాత్రా|मात्रा)\s+(?:ని\s+|ను\s+|నుండి\s+)?(\d+(?:\.\d+)?)\s*([a-zA-Z\u0C00-\u0C7F\u0900-\u097F]+)?(?:\s*(?:కి|కు|గా|ki|ku|ko|में|तक))?\s*(?:మార్చు|మార్చండి|marchu|maarchu|kar\s*do|badlo|చేయి)?$/i
    );

  if (quantityCorrection) {
    const qtyFieldId =
      values.step === 'need' &&
      form.fields.some((f) => f.id === 'needQuantity')
        ? 'needQuantity'
        : form.fields.find(
            (f) =>
              f.id === 'directQuantity' ||
              f.id === 'quantity' ||
              f.id === 'quantityRequired'
          )?.id;
    const quantityField = form.fields.find((f) => f.id === qtyFieldId);
    const unitField = form.fields.find(
      (f) => f.id === 'directUnit' || f.id === 'unit'
    );
    if (quantityField) {
      const updatesToApply: Array<{ field: string; value: string | number }> = [
        { field: quantityField.id, value: Number(quantityCorrection[1]) },
      ];
      if (quantityCorrection[2] && unitField?.options) {
        const mappedUnit = mapLocalizedUnit(
          quantityCorrection[2],
          unitField.options
        );
        if (mappedUnit && values[unitField.id] !== mappedUnit) {
          updatesToApply.push({ field: unitField.id, value: mappedUnit });
        }
      }
      const validation = validateProposedFieldUpdates({
        formDef: form,
        updates: updatesToApply,
        allowOverwriteManual: true,
        formMeta,
      });
      if (validation.rejected.length) {
        return localFormReply(
          language,
          form.formId,
          [],
          computeMissingRequiredFields(form, values, formMeta),
          validation.rejected[0].reason
        );
      }
      const updated = { ...values };
      for (const upd of validation.accepted) updated[upd.field] = upd.value;
      const after = computeMissingRequiredFields(form, updated, formMeta);
      const next = form.fields.find((field) => after.includes(field.id));
      const reply = next
        ? localizedReplyPrefix(
            language,
            `Updated ${quantityField.label} to ${quantityCorrection[1]}. Next, please provide the ${next.label.toLowerCase()}.`,
            `${quantityField.label} ను ${quantityCorrection[1]} కు మార్చాను. తదుపరి, ${next.label} చెప్పండి.`,
            `${quantityField.label} को ${quantityCorrection[1]} कर दिया गया है। अगला, ${next.label} बताइए।`
          )
        : localizedReplyPrefix(
            language,
            'The form details are ready for review. Check them, then submit using the form’s normal Submit button or ask me to submit.',
            'వివరాలు సిద్ధంగా ఉన్నాయి. ఫారమ్‌ను పరిశీలించి Submit నొక్కండి.',
            'जानकारी तैयार है। फ़ॉर्म देखें और Submit दबाएँ।'
          );
      const result = localFormReply(
        language,
        form.formId,
        validation.accepted,
        after,
        reply
      );
      return {
        ...result,
        action: after.length ? 'UPDATE_FIELD' : 'FORM_READY',
        ...(after.length
          ? {}
          : { reviewSummary: buildReviewSummary(form, updated, formMeta) }),
      };
    }
  }

  // Only perform progressive sequential slot-filling when conversationFormActive is active
  if (!context?.conversationFormActive) return null;

  const missing = computeMissingRequiredFields(form, values, formMeta);
  const nextField = form.fields.find((field) => missing.includes(field.id));
  if (!nextField) return null;

  let value: string | number | boolean | null | undefined;
  if (nextField.type === 'number') {
    const match = answer.match(
      /^(\d+(?:\.\d+)?)\s*(kg|kgs|litres?|l|packets?|meals?|sets?|pieces?|boxes?|kits?|units?|కేజీలు|కిలో|किलो)?$/i
    );
    if (!match) return null;
    value = Number(match[1]);
  } else if (nextField.type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(answer)) {
      return localFormReply(
        language,
        form.formId,
        [],
        missing,
        `Please enter ${nextField.label} in YYYY-MM-DD format.`
      );
    }
    value = answer;
  } else if (nextField.type === 'time') {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(answer)) {
      return localFormReply(
        language,
        form.formId,
        [],
        missing,
        `Please enter ${nextField.label} in HH:MM format.`
      );
    }
    value = answer;
  } else if (nextField.type === 'boolean') {
    if (/^(yes|true|అవును|हाँ)$/i.test(answer)) value = true;
    else if (/^(no|false|కాదు|नहीं)$/i.test(answer)) value = false;
    else return null;
  } else if (nextField.type === 'enum') {
    const normalized = answer.toLowerCase().replace(/[_-]/g, ' ').trim();
    value = nextField.options?.find(
      (option) => option.toLowerCase().replace(/[_-]/g, ' ') === normalized
    );
    if (value === undefined && nextField.optionLabels) {
      value = nextField.options?.find((opt) => {
        const meta = nextField.optionLabels?.[opt];
        return (
          meta?.label.toLowerCase() === normalized ||
          meta?.aliases?.some((al) => al.toLowerCase() === normalized)
        );
      });
    }
    if (value === undefined) return null;
  } else {
    return null;
  }

  const validation = validateProposedFieldUpdates({
    formDef: form,
    updates: [{ field: nextField.id, value }],
    formMeta,
  });
  if (validation.rejected.length) {
    return localFormReply(
      language,
      form.formId,
      [],
      missing,
      validation.rejected[0].reason
    );
  }
  const updated = { ...values, [nextField.id]: validation.accepted[0].value };
  const nextMissing = computeMissingRequiredFields(form, updated, formMeta);
  const fieldUpdates = validation.accepted;
  if (nextMissing.length === 0) {
    const summary = buildReviewSummary(form, updated, formMeta);
    const reply = localizedReplyPrefix(
      language,
      'The form details are ready for review. Check them, then submit using the form’s normal Submit button.',
      'వివరాలు సిద్ధంగా ఉన్నాయి. దయచేసి ఫారమ్‌ను పరిశీలించి Submit నొక్కండి.',
      'जानकारी तैयार है। फ़ॉर्म देखें और Submit दबाएँ।'
    );
    return {
      ...localFormReply(language, form.formId, fieldUpdates, [], reply),
      action: 'FORM_READY',
      missingFields: [],
      reviewSummary: summary,
    };
  }
  const next = form.fields.find((field) => nextMissing.includes(field.id));
  const reply = next
    ? localizedReplyPrefix(
        language,
        `Next, please provide the ${next.label.toLowerCase()}.`,
        `తదుపరి, ${next.label} చెప్పండి.`,
        `अगला, ${next.label} बताइए।`
      )
    : '';
  return {
    ...localFormReply(language, form.formId, fieldUpdates, nextMissing, reply),
    action: 'FILL_FORM',
  };
}

function getFormsRouteForRole(role: UserRole): string | null {
  if (role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE') {
    return '/donor?action=donate';
  }
  if (role === 'RESTAURANT_REPRESENTATIVE') {
    return '/restaurant/offers/new';
  }
  if (role === 'INSTITUTION_REPRESENTATIVE') {
    return '/institution/requests/new';
  }
  return null;
}

function localFormReply(
  language: ChatLanguage,
  formId: string,
  fieldUpdates: LocalChatbotReply['fieldUpdates'],
  missingFields: string[],
  reply: string
): LocalChatbotReply {
  return {
    reply,
    action: 'FILL_FORM',
    route: null,
    formId,
    fieldUpdates,
    missingFields,
    rejectedFields: [],
    language,
    providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
  };
}
