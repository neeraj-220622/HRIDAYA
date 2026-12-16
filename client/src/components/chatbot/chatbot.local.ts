import type { UserRole } from '../../types/auth';
import { getApprovedChatRoute } from './chatbot.routes';
import type { ChatbotApiResponse, SpeechLanguage } from './chatbot.types';

const NAV_VERB =
  /\b(open|go\s+to|go|take\s+me|navigate|show|view|find|browse|visit|open\s+cheyyi|open\s+cheyandi|teesukellu|teeskellu|tisukellu|chupinchu|chupettu|vellu|vellandi|teruvu|teravandi|dikhao|kholo|le\s+chalo|chalo)\b|(?:తీసుకుని\s*వెళ్ళు|తీసుకెళ్ళు|తీసుకెళ్లు|వెళ్ళు|వెళ్లు|ఓపెన్\s*చేయి|ఓపెన్\s*చేయండి|చూపించు|చూపెట్టు|తెరవ|తెరువు|చూడ|देखो|दिखाओ|खोलो|ले\s*चलो|जाओ)/i;

const DIRECT_DEST =
  /\b(giving\s+tab|my\s+donations?|donation\s+history|nearby\s+institutions|help\s+and\s+support|help\s*&\s*support|my\s+notifications|notifications)\b|(?:గివింగ్|నా\s+డొనేషన్స్|డొనేషన్\s+హిస్టరీ|నా\s+ప్రొఫైల్|నా\s+విరాళాలు|దగ్గరలో\s+ఉన్న\s+సంస్థ|సమీప\s+సంస్థ|డొనేషన్\s+ఫారం|దానం\s+ఫారం|నోటిఫికేషన్|హెల్ప్\s*(?:&|మరియు|అండ్)?\s*సపోర్ట్|సపోర్ట్|मेरे\s+दान|मदद\s+और\s+सपोर्ट)/i;

const copy = {
  'en-IN': {
    hello:
      'Hello! I can help you navigate HRIDAYA, open notifications or Help & Support, or fill forms step by step.',
    thanks: "You're welcome. Let me know if you need anything else.",
    help:
      'I can guide you to approved HRIDAYA pages, fill and modify form controls, show notifications, and open Help & Support inside your Profile where FAQs and support tickets live.',
    support:
      'Opening Help & Support inside your Profile. You can read role-specific FAQs and submit a support ticket there.',
    notifications:
      'HRIDAYA shows live notifications in the top navigation bell (there is no separate standalone notifications page). Opening your notifications now.',
    cancel: 'The chatbot form session is cancelled. Your form has not been submitted.',
    next: 'Tell me the next detail you want to add, or answer the form question.',
    back: 'You can correct an earlier answer by naming the field and its new value.',
    repeat: 'Please repeat the current form question, or tell me which message to repeat.',
    navigate: 'Opening the approved HRIDAYA page.',
  },
  'te-IN': {
    hello:
      'నమస్కారం! HRIDAYA పేజీకి వెళ్లడంలో, నోటిఫికేషన్లు లేదా హెల్ప్ & సపోర్ట్ తెరవడంలో, ఫారమ్ నింపడంలో సహాయం చేస్తాను.',
    thanks: 'ధన్యవాదాలు! ఇంకా ఏదైనా సహాయం కావాలంటే చెప్పండి.',
    help:
      'ఆమోదించిన పేజీలకు వెళ్లడం, దాత/రెస్టారెంట్/సంస్థ ఫారమ్‌లు నింపడం, నోటిఫికేషన్లు చూపించడం మరియు ప్రొఫైల్‌లోని హెల్ప్ & సపోర్ట్ తెరవడం చేయగలను.',
    support:
      'మీ ప్రొఫైల్‌లోని హెల్ప్ & సపోర్ట్ విభాగాన్ని తెరుస్తున్నాను. అక్కడ FAQలు మరియు సపోర్ట్ టికెట్ సౌకర్యం ఉంది.',
    notifications:
      'HRIDAYA లో ప్రత్యేక నోటిఫికేషన్ పేజీ లేదు; పై నావిగేషన్ బార్‌లోని బెల్ ఐకాన్‌లో నోటిఫికేషన్లు ఉంటాయి. ఇప్పుడు నోటిఫికేషన్లు తెరుస్తున్నాను.',
    cancel: 'చాట్‌బాట్ ఫారమ్ సెషన్ రద్దు చేయబడింది. ఫారమ్ సమర్పించబడలేదు.',
    next: 'తదుపరి వివరాన్ని చెప్పండి లేదా ఫారమ్‌లోని ప్రస్తుత ప్రశ్నకు సమాధానం ఇవ్వండి.',
    back: 'మునుపటి సమాధానాన్ని సరిచేయడానికి ఫీల్డ్ పేరు మరియు కొత్త విలువ చెప్పండి.',
    repeat: 'ఫారమ్‌లోని ప్రస్తుత ప్రశ్నను మళ్లీ చెప్పండి.',
    navigate: 'ఆమోదించిన HRIDAYA పేజీకి వెళ్తున్నాను.',
  },
  'hi-IN': {
    hello:
      'नमस्ते! मैं HRIDAYA पेज खोलने, नोटिफिकेशन या हेल्प एंड सपोर्ट दिखाने और फ़ॉर्म भरने में मदद कर सकता हूँ।',
    thanks: 'आपका स्वागत है। और मदद चाहिए तो बताइए।',
    help:
      'मैं स्वीकृत पेज खोलने, फ़ॉर्म भरने, नोटिफिकेशन दिखाने और प्रोफ़ाइल के हेल्प एंड सपोर्ट सेक्शन को खोलने में मदद कर सकता हूँ।',
    support:
      'आपकी प्रोफ़ाइल में हेल्प एंड सपोर्ट सेक्शन खोल रहा हूँ। वहाँ FAQ और सपोर्ट टिकट की सुविधा उपलब्ध है।',
    notifications:
      'HRIDAYA में अलग नोटिफिकेशन पेज नहीं है; ऊपर नेविगेशन बार के बेल आइकन में नोटिफिकेशन दिखते हैं। अभी नोटिफिकेशन खोल रहा हूँ।',
    cancel: 'चैटबॉट फ़ॉर्म सत्र रद्द है। फ़ॉर्म जमा नहीं हुआ है।',
    next: 'अगली जानकारी बताइए या फ़ॉर्म के मौजूदा सवाल का जवाब दीजिए।',
    back: 'पहले जवाब को बदलने के लिए फ़ील्ड का नाम और नया मान बताइए।',
    repeat: 'फ़ॉर्म का मौजूदा सवाल फिर से पूछें।',
    navigate: 'स्वीकृत HRIDAYA पेज खोल रहा हूँ।',
  },
};

function matchClientRoute(role: UserRole, text: string): string | null {
  const isDonorLike = role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE';

  if (
    isDonorLike &&
    (/\b(admin|field\s+officer|verification\s+officer)\b/i.test(text) ||
      /\b(institution|restaurant)\s+(dashboard|donations|requests|offers)\b/i.test(text))
  ) {
    return null;
  }

  if (
    /\b(help\s*&\s*support|help\s+and\s+support|contact\s+support|support\s+ticket|support\s+page|support\s+section|get\s+support|open\s+support|open\s+help|need\s+support|customer\s+support)\b|(?:హెల్ప్\s*(?:&|మరియు|అండ్)?\s*సపోర్ట్|సపోర్ట్\s*(?:పేజీ|విభాగం|ఓపెన్|చూపించు|కు|కి|సెక్షన్)?|సహాయం\s+కోసం\s+సంప్రదించ|सपोर्ट|मदद\s+और\s+सपोर्ट)/i.test(
      text
    )
  ) {
    if (isDonorLike) return '/donor?tab=profile&panel=help';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/profile?section=support';
    if (role === 'RESTAURANT_REPRESENTATIVE') return '/restaurant/profile?section=help';
  }

  if (
    isDonorLike &&
    (/\b(nearby|near\s+me|nearest)\b.*\b(institutions?|homes?|orphanages?|old[\s-]?age\s+homes?)\b|\b(nearby\s+institutions)\b/i.test(text) ||
      /(?:దగ్గరలో|దగ్గర|సమీప).*(?:సంస్థ|హోమ్|ఆశ్రమ)|(?:daggara|daggarlo|samipamlo).*(?:samstha|institution|home)/i.test(text))
  ) {
    return '/donor?tab=explore&view=nearby';
  }

  if (
    /\b(giving(\s+tab)?|my\s+donations?|donation\s+history|giving\s+history|track\s+(?:my\s+)?donations?)\b|(?:గివింగ్(?:\s+ట్యాబ్)?|నా\s+డొనేషన్స్|డొనేషన్\s+హిస్టరీ|డొనేషన్స్\s+చూపించు|నా\s+విరాళాలు|విరాళాల\s+చరిత్ర|मेरे\s+दान|दान\s+इतिहास)/i.test(
      text
    )
  ) {
    if (isDonorLike) return '/donor?tab=giving';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/donations';
    if (role === 'RESTAURANT_REPRESENTATIVE') {
      return /\b(history|past|previous)\b|హిస్టరీ|చరిత్ర|इतिहास/i.test(text)
        ? '/restaurant/history'
        : '/restaurant/donations';
    }
  }

  if (!NAV_VERB.test(text) && !DIRECT_DEST.test(text)) {
    return null;
  }

  if (/\b(notification\s+preferences|notification\s+settings)\b/i.test(text)) {
    if (isDonorLike) return '/donor?tab=profile&panel=preferences';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/profile?section=preferences';
  }

  if (/\b(profile|my\s+profile)\b|(?:ప్రొఫైల్|నా\s+ప్రొఫైల్|प्रोफ़ाइल|प्रोफाइल)/i.test(text)) {
    if (isDonorLike) return '/donor?tab=profile';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/profile';
    if (role === 'RESTAURANT_REPRESENTATIVE') return '/restaurant/profile';
  }

  if (isDonorLike && /\b(community(\s+tab)?|drives?)\b|(?:కమ్యూనిటీ(?:\s+ట్యాబ్)?)/i.test(text)) {
    return '/donor?tab=community';
  }

  if (
    isDonorLike &&
    (/\b(donate|donation\s+form|direct\s+donation|give\s+items|make\s+a?\s*donation)\b/i.test(text) ||
      /(?:డొనేషన్\s+ఫారం|దానం\s+ఫారం|దానం\s+తెరవ|విరాళం\s+ఫారం|दान\s+खोल)/i.test(text))
  ) {
    return '/donor?action=donate';
  }

  if (/\b(explore|needs|find\s+needs)\b|(?:ఎక్స్‌ప్లోర్|ఎక్స్ప్లోర్|అవసరాలు\s+చూడ|అవసరాలు|ज़रूरतें\s+देख)/i.test(text)) {
    if (isDonorLike) return '/donor?tab=explore';
    if (role === 'RESTAURANT_REPRESENTATIVE') return '/restaurant/explore';
    if (role === 'INSTITUTION_REPRESENTATIVE') return '/institution/requests';
  }

  if (role === 'INSTITUTION_REPRESENTATIVE') {
    if (/\b(create|open|go\s+to|new)\b.*\b(need|request)\b|(?:అవసరం\s+సృష్టించ|नई\s+मांग)/i.test(text)) {
      return '/institution/requests/new';
    }
    if (/\b(incoming\s+donations|contributions|donations)\b|(?:విరాళాలు|योगदान)/i.test(text)) {
      return '/institution/donations';
    }
    if (/\b(food\s+offers|offers)\b|(?:ఆహార\s+ఆఫర్)/i.test(text)) {
      return '/institution/offers';
    }
    if (/\b(history|past)\b|(?:హిస్టరీ|చరిత్ర)/i.test(text)) {
      return '/institution/history';
    }
  }

  if (role === 'RESTAURANT_REPRESENTATIVE') {
    if (/\b(create|open|go\s+to|new)\b.*\b(food\s+)?offer\b|(?:ఆహార\s+ఆఫర్|खाद्य\s+ऑफर)/i.test(text)) {
      return '/restaurant/offers/new';
    }
    if (/\b(updates?)\b/i.test(text)) return '/restaurant/updates';
    if (/\b(restaurant\s+donations|received\s+donations|donations)\b|(?:రెస్టారెంట్\s+విరాళాలు)/i.test(text)) {
      return '/restaurant/donations';
    }
    if (/\b(history|past)\b|(?:హిస్టరీ|చరిత్ర)/i.test(text)) return '/restaurant/history';
  }

  return null;
}

export function handleLocalCommand(
  text: string,
  role: UserRole,
  language: SpeechLanguage,
  hasActiveForm = false
): ChatbotApiResponse | null {
  const normalized = text.trim().toLowerCase().replace(/[.!?।]+$/g, '');
  const t = copy[language];
  let action: ChatbotApiResponse['action'] = 'ANSWER';
  let reply: string | null = null;
  let route: string | null = null;

  if (
    /\b(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(telugu|తెలుగు|तेलुगु)/i.test(normalized)
  ) {
    reply = 'భాష తెలుగులోకి మార్చబడింది.';
  } else if (
    /\b(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(hindi|हिंदी|हिन्दी)/i.test(normalized)
  ) {
    reply = 'भाषा हिंदी में बदल दी गई है।';
  } else if (
    /\b(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(english|अंग्रेज़ी|ఇంగ్లీష్)/i.test(normalized)
  ) {
    reply = 'Language changed to English.';
  } else if (/^(hi|hello|hey|namaste|namaskaram|నమస్కారం|नमस्ते)$/.test(normalized)) {
    reply = t.hello;
  } else if (/^(thanks?|thank you|ధన్యవాదాలు|धन्यवाद)$/.test(normalized)) {
    reply = t.thanks;
  } else if (
    /^(cancel|stop|రద్దు|रद्द)$/.test(normalized) ||
    /\b(cancel\s+(?:this\s+)?(?:form|autofill|submission))\b/i.test(normalized)
  ) {
    reply = t.cancel;
    action = 'CANCEL_ACTION';
  } else if (/^(back|previous|వెనుకకు|पीछे)$/.test(normalized)) {
    reply = t.back;
  } else if (
    /\b(notifications?|alerts?)\b|(?:నోటిఫికేషన్|నోటిఫికేషన్స్|నోటిఫికేషన్లు|సూచనలు|नोटिफिकेशन|नोटिफ़िकेशन|सूचना)/i.test(
      text
    )
  ) {
    reply = t.notifications;
    action = 'OPEN_NOTIFICATIONS';
  } else if (/^(help|what can you do|సహాయం|मदद)$/.test(normalized)) {
    reply = t.help;
    action = 'SHOW_HELP';
  } else {
    // Avoid hijacking form commands such as "Community ga change cheyyi" while form is mounted
    if (hasActiveForm && /\b(community|individual|quantity|kg|submit|review)\b|కమ్యూనిటీ|ఇండివిజువల్|క్వాంటిటీ/i.test(text)) {
      return null;
    }
    const candidate = matchClientRoute(role, text);
    if (candidate && getApprovedChatRoute(role, candidate)) {
      route = candidate;
      action = 'NAVIGATE';
      reply =
        candidate.includes('help') || candidate.includes('support')
          ? t.support
          : t.navigate;
    }
  }

  if (!reply) return null;
  return {
    reply,
    action,
    route,
    formId: null,
    fieldUpdates: [],
    missingFields: [],
    rejectedFields: [],
    language: language.slice(0, 2) as 'en' | 'te' | 'hi',
    providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
  };
}
