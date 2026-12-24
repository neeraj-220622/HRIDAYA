import { UserRole } from '../../models/user.model';
import {
  ChatbotLanguage,
  ClientChatAction,
  DraftSessionState,
  getAllowedRoutesForRole,
} from './chatbot.validator';

export const INTENT_CATEGORIES = [
  'GENERAL_QUERY',
  'NAVIGATION',
  'DONATION_GUIDANCE',
  'CREATE_DONATION',
  'FILL_FORM',
  'UPDATE_FORM',
  'KEEP_EXISTING_VALUE',
  'SUBMISSION_REQUEST',
  'FORM_CONFIRMATION',
  'FORM_CANCELLATION',
  'FORM_SUBMISSION_GUIDANCE',
  'HISTORY_QUERY',
  'DONATION_TRACKING',
  'OTHER_APPLICATION_ACTION',
] as const;

export type IntentCategory = (typeof INTENT_CATEGORIES)[number];

export type StrictConversationSubIntent =
  | 'ANSWER_PENDING_QUESTION'
  | 'MODIFY_EXISTING_FIELD'
  | 'KEEP_EXISTING_VALUE'
  | 'NAVIGATION'
  | 'SUBMISSION_REQUEST'
  | 'GENERAL_QUESTION'
  | 'CLARIFICATION'
  | 'CANCEL_OR_EXIT';

export interface NavigationMatch {
  route: string | null;
  authorized: boolean;
  label: string;
}

export interface ClassifiedIntent {
  category: IntentCategory;
  subIntent?: StrictConversationSubIntent;
  interruptsActiveDraft: boolean;
  navigationMatch?: NavigationMatch;
  targetFormId?: string | null;
  keepTargetField?: string | null;
  resumesDraft?: boolean;
}

interface RouteTargetRule {
  intentCategory: 'HISTORY_QUERY' | 'DONATION_TRACKING' | 'NAVIGATION';
  label: string;
  patterns: RegExp[];
  roleRoutes: Partial<Record<UserRole, string>>;
  requiredRoles?: readonly UserRole[];
  requiresNavVerb?: boolean;
}

/**
 * Complete role-aware navigation registry mapped strictly to actual React Router
 * routes and dashboard tabs. Ordered from most specific to most general.
 */
const ROUTE_TARGET_RULES: readonly RouteTargetRule[] = [
  {
    intentCategory: 'HISTORY_QUERY',
    label: 'donation history',
    patterns: [
      /\b((my\s+)?(food\s+)?donation\s+history|previous\s+(food\s+)?donations?|past\s+(food\s+)?donations?|my\s+history|contribution\s+history|fulfilment\s+history|my\s+past\s+giving|history\s+page)\b/i,
      /(डोनेशन|दान)\s*हिस्ट्री|(मेरी|मेरा|पिछली|पिछला)?\s*हिस्ट्री(\s*पेज)?|पिछले\s*दान|दान\s*इतिहास/i,
      /(డొనేషన్|నా|గత|దాన)?\s*హిస్టరీ(\s*పే[జీజ్])?|గత\s*విరాళాలు|దాన\s*చరిత్ర|విరాళాల\s*చరిత్ర/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=giving',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=giving',
      RESTAURANT_REPRESENTATIVE: '/restaurant/history',
      INSTITUTION_REPRESENTATIVE: '/institution/history',
    },
  },
  {
    intentCategory: 'HISTORY_QUERY',
    label: 'donation history',
    patterns: [/\bhistory\b/i],
    roleRoutes: {
      DONOR: '/donor?tab=giving',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=giving',
      RESTAURANT_REPRESENTATIVE: '/restaurant/history',
      INSTITUTION_REPRESENTATIVE: '/institution/history',
    },
    requiresNavVerb: true,
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'create food offer',
    patterns: [
      /\b((?:open|show|go\s+to|take\s+me\s+to|navigate\s+to)?\s*(?:the\s+|my\s+)?(?:new\s+|create\s+|surplus\s+)?food\s+offers?\s+(?:creation(?:\s+form|\s+page)?|form|page)|(?:create|new|add)\s+(?:a\s+)?(?:new\s+)?(?:surplus\s+)?food\s+offers?|surplus\s+food\s+(?:offer\s+)?(?:creation|form|page)|open\s+surplus\s+food|publish\s+surplus\s+food\s+page|\/restaurant\/offers\/new)\b/i,
      /न(?:या|ए|ई)\s*(?:फ\u093C?|फ़)ूड\s*ऑ(?:फ\u093C?|फ़)र|(?:फ\u093C?|फ़)ूड\s*ऑ(?:फ\u093C?|फ़)र\s*(?:बना|पेज|(?:फ\u093C?|फ़)ॉर्म)/i,
      /కొత్త\s*ఫుడ్\s*ఆఫర్|ఫుడ్\s*(?:ఆఫర్|డొనేషన్)\s*(?:ఫా[ర]?మ్|పే[జీజ్])/i,
    ],
    roleRoutes: {
      RESTAURANT_REPRESENTATIVE: '/restaurant/offers/new',
    },
    requiredRoles: ['RESTAURANT_REPRESENTATIVE'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'food donations',
    patterns: [
      /\b((?:my\s+)?food\s+donations?|(?:my\s+|incoming\s+|surplus\s+|restaurant\s+)food\s+offers?(?!\s+(?:creation|form|page))|food\s+offers?(?!\s+(?:creation|form|page)))\b/i,
      /मेरे\s*(?:फ\u093C?|फ़)ूड\s*दान|(?:फ\u093C?|फ़)ूड\s*ऑ(?:फ\u093C?|फ़)र(?!\s*(?:बना|पेज|(?:फ\u093C?|फ़)ॉर्म))/i,
      /నా\s*ఫుడ్\s*విరాళాలు|ఫుడ్\s*ఆఫర్(?:లు|్లు)?(?!\s*(?:ఫా[ర]?మ్|పే[జీజ్]))/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=giving',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=giving',
      RESTAURANT_REPRESENTATIVE: '/restaurant/donations',
      INSTITUTION_REPRESENTATIVE: '/institution/offers',
    },
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'food donations',
    patterns: [
      /\b(?:my\s+)?offers?(?:\s+page)?\b/i,
      /(?:मेरे|मेरी)?\s*ऑ(?:फ\u093C?|फ़)र(?:\s*पेज)?/i,
      /(?:నా)?\s*ఆఫర్(?:లు|్లు)(?:\s*పే[జీజ్])?/i,
    ],
    roleRoutes: {
      RESTAURANT_REPRESENTATIVE: '/restaurant/donations',
      INSTITUTION_REPRESENTATIVE: '/institution/offers',
    },
    requiredRoles: ['RESTAURANT_REPRESENTATIVE', 'INSTITUTION_REPRESENTATIVE'],
    requiresNavVerb: true,
  },
  {
    intentCategory: 'DONATION_TRACKING',
    label: 'my donations',
    patterns: [
      /\b(track(ing)?\s+(my\s+)?(donation|donations|offer|offers|delivery)|donation\s+tracking|my\s+giving|received\s+donations?|incoming\s+contributions?|my\s+donations?\b(?!\s+(?:draft|form))|(?:my|our)\s+contributions?|(?:see|view|show|check)\s+(?:(?:my|our)\s+)?contributions?)\b/i,
      /मेरे\s*दान|मेरा\s*योगदान|डोनेशन\s*ट्रैक|प्राप्त\s*दान/i,
      /నా\s*విరాళాలు|నా\s*డొనేషన్లు|విరాళాన్ని\s*ట్రాక్|వచ్చిన\s*విరాళాలు/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=giving',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=giving',
      RESTAURANT_REPRESENTATIVE: '/restaurant/donations',
      INSTITUTION_REPRESENTATIVE: '/institution/donations',
    },
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'delivery updates',
    patterns: [
      /\b(delivery\s+updates?|delivery\s+coordination|pickup\s+updates?)\b/i,
      /डिलीवरी\s*अपडेट/i,
      /డెలివరీ\s*అప్‌డేట్/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=giving',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=giving',
      RESTAURANT_REPRESENTATIVE: '/restaurant/updates',
      INSTITUTION_REPRESENTATIVE: '/institution/donations',
    },
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'create new need',
    patterns: [
      /\b(create\s+(a\s+)?(new\s+)?(institution(al)?\s+)?(need|request)|publish\s+(a\s+)?need|\/institution\/requests\/new)\b/i,
      /नई\s*आवश्यकता\s*बनाएं|नई\s*जरूरत/i,
      /కొత్త\s*అవసరం\s*సృష్టించండి/i,
    ],
    roleRoutes: {
      INSTITUTION_REPRESENTATIVE: '/institution/requests/new',
    },
    requiredRoles: ['INSTITUTION_REPRESENTATIVE'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'institutional requirements',
    patterns: [
      /\b(my\s+requirements?|my\s+institutional\s+requests?|\/institution\/requests)\b/i,
      /संस्था\s*की\s*आवश्यकता|मेरी\s*आवश्यकताएं/i,
      /నా\s*అవసరాలు|సంస్థ\s*అవసరాలు/i,
    ],
    roleRoutes: {
      INSTITUTION_REPRESENTATIVE: '/institution/requests',
    },
    requiredRoles: ['INSTITUTION_REPRESENTATIVE'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'search requests',
    patterns: [
      /\b(search\s+(?:(?:food|matching|institution(?:al)?)\s+)?requests?|search\s+(?:matching\s+)?needs?|\/restaurant\/search)\b/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=explore',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=explore',
      RESTAURANT_REPRESENTATIVE: '/restaurant/search',
      INSTITUTION_REPRESENTATIVE: '/institution/requests',
    },
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'explore available requests',
    patterns: [
      /\b(explore\s+(available\s+)?(requests?|needs?)|available\s+(requests?|needs?)|institution(al)?\s+needs?|nearby\s+institutions?|browse\s+(requests?|needs?)|find\s+institutions?|view\s+needs?)\b/i,
      /आस-पास\s*की\s*संस्था|उपलब्ध\s*आवश्यकता|अनुरोध\s*देखें/i,
      /దగ్గరలోని\s*సంస్థలు|అందుబాటులో\s*ఉన్న\s*అవసరాలు|అభ్యర్థనలు\s*చూడు/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=explore',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=explore',
      RESTAURANT_REPRESENTATIVE: '/restaurant/explore',
      INSTITUTION_REPRESENTATIVE: '/institution/requests',
    },
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'community drives',
    patterns: [
      /\b(community\s+drives?|clothing\s+drives?|my\s+communit(y|ies)|communities\s+tab|community\s+tab)\b/i,
      /कम्युनिटी\s*ड्राइव|समुदाय/i,
      /కమ్యూనిటీ\s*డ్రైవ్/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=community',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=community',
    },
    requiredRoles: ['DONOR', 'COMMUNITY_REPRESENTATIVE'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'Celebrate with Purpose',
    patterns: [
      /\b(celebrate\s+with\s+purpose|special\s+occasion\s+page|plan\s+(an?\s+)?occasion)\b/i,
    ],
    roleRoutes: {
      DONOR: '/donor?action=occasion',
    },
    requiredRoles: ['DONOR'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'verification status',
    patterns: [
      /\b(verification\s+status|application\s+status|inspection\s+status|pending\s+verification)\b/i,
    ],
    roleRoutes: {
      INSTITUTION_REPRESENTATIVE: '/institution/pending',
      RESTAURANT_REPRESENTATIVE: '/restaurant/status',
    },
    requiredRoles: ['INSTITUTION_REPRESENTATIVE', 'RESTAURANT_REPRESENTATIVE'],
    requiresNavVerb: true,
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'profile',
    patterns: [
      /\b((?:my\s+|account\s+)?profile(?:\s+(?:page|tab|section|settings))?)\b/i,
      /(?:मेरी|मेरा)?\s*प्रो(?:फ\u093C?|फ़)ाइल(\s*पेज)?/i,
      /(?:నా)?\s*ప్ర[ొో](?:ఫై|పై)ల్(\s*పే[జీజ్])?/i,
    ],
    roleRoutes: {
      DONOR: '/donor?tab=profile',
      COMMUNITY_REPRESENTATIVE: '/donor?tab=profile',
      RESTAURANT_REPRESENTATIVE: '/restaurant/profile',
      INSTITUTION_REPRESENTATIVE: '/institution/profile',
    },
    requiresNavVerb: true,
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'institution dashboard',
    patterns: [/\b(institution\s+dashboard|\/institution\/dashboard)\b/i],
    roleRoutes: {
      INSTITUTION_REPRESENTATIVE: '/institution/dashboard',
    },
    requiredRoles: ['INSTITUTION_REPRESENTATIVE'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'restaurant dashboard',
    patterns: [/\b(restaurant\s+dashboard|\/restaurant)\b/i],
    roleRoutes: {
      RESTAURANT_REPRESENTATIVE: '/restaurant',
    },
    requiredRoles: ['RESTAURANT_REPRESENTATIVE'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'admin verification',
    patterns: [/\b(admin\s+verification|admin\s+portal|\/admin\/verification|\/officer\/verification)\b/i],
    roleRoutes: {},
    requiredRoles: ['ADMIN', 'VERIFICATION_OFFICER'],
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'dashboard',
    patterns: [
      /\b(my\s+dashboard|dashboard|home\s+page|home\s+tab|donor\s+home)\b/i,
      /डैश[\s-]*बोर्ड|होम\s*पेज/i,
      /డ్యాష్[\s\u200C]*బోర్డ్|డాష్[\s\u200C]*బోర్డ్|దాష్[\s\u200C]*బోర్డ్|హోమ్\s*పే[జీజ్]/i,
    ],
    roleRoutes: {
      DONOR: '/donor',
      COMMUNITY_REPRESENTATIVE: '/donor',
      RESTAURANT_REPRESENTATIVE: '/restaurant',
      INSTITUTION_REPRESENTATIVE: '/institution/dashboard',
    },
    requiresNavVerb: true,
  },
  {
    intentCategory: 'NAVIGATION',
    label: 'donation form',
    patterns: [
      /\b((?:take\s+me\s+to|open|show(?:\s+me)?|go\s+(?:back\s+)?to|navigate\s+to|bring\s+me\s+to|head\s+to|switch\s+to)\s+(?:the\s+|a\s+)?(?:donation\s+form|donation\s+page|donate\s+page|donation\s+creation|new\s+donation|donation\s+modal)|(?:start|begin|add)\s+(?:a\s+)?(?:new\s+)?donation|let\s+me\s+add\s+(?:a\s+)?donation|donation\s+page|donate\s+page|donation\s+creation|open\s+donate|\/donor\?action=donate)\b/i,
      /(?:डोनेशन|दान|(?:फ\u093C?|फ़)ूड\s*ऑ(?:फ\u093C?|फ़)र)\s*(?:पेज|(?:फ\u093C?|फ़)ॉर्म)|नया\s*दान\s*(?:शुरू|खोल|बना|(?:फ\u093C?|फ़)ॉर्म|पेज)/i,
      /(?:డొనేషన్|విరాళం|దానం|ఆహార\s*దాన)\s*(?:పే[జీజ్]|ఫా[ర]?మ్)|కొత్త\s*(?:విరాళం|దానం)\s*(?:తెరవ|ప్రారంభ|ఫా[ర]?మ్|పే[జీజ్])/i,
    ],
    roleRoutes: {
      DONOR: '/donor?action=donate',
      COMMUNITY_REPRESENTATIVE: '/donor?action=donate',
      RESTAURANT_REPRESENTATIVE: '/restaurant/offers/new',
    },
    requiredRoles: ['DONOR', 'COMMUNITY_REPRESENTATIVE', 'RESTAURANT_REPRESENTATIVE'],
  },
];

function isExplicitNavigationVerb(message: string): boolean {
  return (
    /\b(take\s+me|go(\s+back)?\s+to|open|show(\s+me)?|navigate|visit|bring\s+me|switch\s+to|head\s+to|where\s+(?:is|are|can\s+i\s+(?:see|find|view|access|open))|view|browse|explore|check|take\s+us)\b/i.test(
      message
    ) ||
    /दिखा(?:ओ|इए|एं)|ले\s*(?:चलो|जाओ|चलें|जाइए)|खोल(?:ो|िए|ें|ना)|जा(?:ओ|एं|इए|ना)|चलो|देख(?:ें|िए)|कहाँ\s*(?:है|देख)/i.test(
      message
    ) ||
    /చూపించు|చూపించండి|చూడు|చూడండి|తీసుకెళ్ళు|తీసుకెళ్లు|తీసుకెళ్లండి|తీసుకువెళ్ళు|తెరువు|తెరవండి|ఓపెన్|వెళ్ళు|వెళ్లు|వెళ్ళండి|వెళ్లండి|వెళ్లాలి|వెళ్ళాలి|వెళ్దాం|ఎక్కడ\s*(?:ఉంది|చూడ)/i.test(
      message
    ) ||
    /\/(donor|institution|restaurant|admin|officer)/i.test(message)
  );
}

export function matchExplicitNavigation(
  message: string,
  role: UserRole
): { category: 'HISTORY_QUERY' | 'DONATION_TRACKING' | 'NAVIGATION'; match: NavigationMatch } | null {
  const allowedRoutes = getAllowedRoutesForRole(role);
  const hasNavVerb = isExplicitNavigationVerb(message);

  // Explicit URL/path requests take immediate precedence
  const pathMatch = message.match(
    /\/(?:donor|institution|restaurant|admin|officer)[a-z0-9/?=&_-]*/i
  );
  if (pathMatch) {
    const requestedPath = pathMatch[0];
    const authorized = allowedRoutes.includes(requestedPath);
    return {
      category: 'NAVIGATION',
      match: {
        route: authorized ? requestedPath : null,
        authorized,
        label: requestedPath,
      },
    };
  }

  for (const rule of ROUTE_TARGET_RULES) {
    const matchedPattern = rule.patterns.some((re) => re.test(message));
    if (!matchedPattern) continue;

    if (rule.requiresNavVerb && !hasNavVerb) {
      continue;
    }

    // Avoid treating "how do I track my donations?" without explicit nav verb differently?
    // Actually if user asks "Where can I see my contributions?", hasNavVerb is true!
    // If user asks "How do I track my donation?", let's also allow direct navigation when clear,
    // EXCEPT if it starts with "how does" or "what is".
    if (/^(what is|how does)\b/i.test(message.trim())) {
      continue;
    }

    const roleRoute = rule.roleRoutes[role] ?? null;
    const isAuthorized =
      roleRoute !== null &&
      allowedRoutes.includes(roleRoute) &&
      (!rule.requiredRoles || rule.requiredRoles.includes(role));

    return {
      category: rule.intentCategory,
      match: {
        route: isAuthorized ? roleRoute : null,
        authorized: isAuthorized,
        label: rule.label,
      },
    };
  }

  return null;
}

export function isAffirmativeConfirmation(message: string): boolean {
  const trimmed = message.trim().toLowerCase();
  return (
    /^(yes|yep|yeah|yup|sure|ok|okay|confirm|proceed|go ahead|do it|fill|fill it|open it|let'?s donate( it)?|yes[,\s]+(please[,\s]+)?(fill(\s+it|\s+the\s+form)?|open(\s+it|\s+the\s+(?:(?:food\s+)?donation|food[\s-]offer|offer)\s+form|\s+the\s+form)?|donate(\s+it)?)|please (fill|open)( it| the form)?|haan|ha|ji|theek hai|bhar do|bharo|avunu|cheyandi|nimpa?ndi)[!.\s]*$/i.test(
      trimmed
    ) ||
    /^(हाँ|हां|जी|ठीक है|भर दें|भर दो|खोलें|हाँ[, ]*(?:[फफ़]ॉर्म\s*(?:भरें|खोलें)|खोलो|भर दो)|अवुनु|అవును|సరే|నింపండి|చేయండి|తెరవండి|అవును[, ]*(?:ఫా[ర]?మ్\s*(?:నింపండి|తెరవండి)|తెరువు))[!.\s]*$/.test(
      message.trim()
    )
  );
}

export function isExplicitCancellation(message: string): boolean {
  const trimmed = message.trim().toLowerCase();
  if (
    /\b(cancel|discard|abandon|abort|stop)\s+(this\s+|the\s+|my\s+)?(donation|form|offer|need|draft|request)\b/i.test(
      trimmed
    ) ||
    /ड्राफ्ट\s*रद्द|दान\s*रद्द|फ़ॉर्म\s*रद्द/i.test(message) ||
    /విరాళం\s*రద్దు|ఫారమ్\s*రద్దు|డ్రాఫ్ట్\s*రద్దు/i.test(message)
  ) {
    return true;
  }
  return (
    /^(no|nope|nah|cancel|stop|don'?t|do not|never mind|not now|nahi|mat|vaddu|oddu)[!.\s]*$/i.test(
      trimmed
    ) ||
    /^(नहीं|मत भरें|रद्द करें|వద్దు|రద్దు చేయండి)[!.\s]*$/.test(
      message.trim()
    )
  );
}

export function isResumeDraftRequest(message: string): boolean {
  const trimmed = message.trim().toLowerCase();
  return (
    /\b(return to|back to|continue|resume|finish|complete)\s+(my\s+|the\s+)?(donation|draft|form|offer|need)\b/i.test(
      trimmed
    ) ||
    /ड्राफ्ट\s*(जारी|वापस)|दान\s*जारी/i.test(message) ||
    /డ్రాఫ్ట్\s*కొనసాగించు|విరాళం\s*కొనసాగించు/i.test(message)
  );
}

export function detectKeepExistingValueIntent(
  message: string,
  pendingField?: string | null
): { matched: boolean; targetField: string | null } {
  const lower = message.trim().toLowerCase();

  // Do not treat compound instructions like "Keep the item Biryani but change its category."
  // as pure KEEP_EXISTING_VALUE when another explicit modification is requested.
  if (
    /\b(?:but|and|instead)\s+(?:change|update|modify|set|switch)\b/i.test(lower) ||
    /\bchange\s+(?:only\s+)?(?:its\s+|the\s+)?(?:item|food\s+item|quantity|amount|category|preparation|prepared|available|availability|address)\s+to\b/i.test(
      lower
    )
  ) {
    return { matched: false, targetField: null };
  }

  const isKeepPhrase =
    /\b(?:keep\s+(?:it|that|this|the\s+(?:existing\s+)?(?:pickup\s+)?(?:address|location|item|quantity|unit|category|preparation\s+time|prepared\s+time|available\s+until|expiry|value|field|one))(?:\s+(?:as\s+it\s+is|unchanged|the\s+same|same|alone))?|as\s+it\s+is|leave\s+(?:it|that|this|the\s+(?:existing\s+)?(?:pickup\s+)?(?:address|location|item|quantity|category|field))?\s*(?:unchanged|alone|as\s+it\s+is)|no\s+(?:need\s+(?:of|for)\s+|need\s+to\s+)?modif(?:ication|y)|no\s+modification\s+(?:required|needed)|no\s+changes?\s+(?:required|needed)|don'?t\s+change\s+(?:that|it|this|the\s+\w+)|do\s+not\s+change\s+(?:that|it|this|the\s+\w+)|same\s+as\s+(?:before|existing|earlier))\b/i.test(
      lower
    ) ||
    /(?:ऐसे\s*ही|वैसा\s*ही|पहले\s*जैसा)\s*(?:रख|रहने\s*दो)|कुछ\s*बदलने\s*की\s*(?:जरूरत|आवश्यकता)\s*नहीं|बदलने\s*की\s*(?:जरूरत|आवश्यकता)\s*नहीं|पुराना\s*पता\s*(?:ही\s*)?रहने\s*दो|(?:पता\s*)?मत\s*बदलो/i.test(
      message
    ) ||
    /అలాగే\s*ఉంచ[ుేండి]*|ఉండనివ్వు|ఎటువంటి\s*మార్పు\s*(?:చేయవద్దు|అవసరం\s*లేదు)|ఏ[మీమి]\s*మార్చ(?:కు|కొద్దు|వద్దు|కో)|మార్చవద్దు|మార్చకు|మార్చాల్సిన\s*అవసరం\s*లేదు|మార్పు(?:లు)?\s*(?:అవసరం|ఏమీ)\s*లేదు|పాత\s*(?:అడ్రస్|చిరునామా)|ఉన్న\s*(?:అడ్రస్|చిరునామా)\s*అలాగే/i.test(
      message
    );

  if (!isKeepPhrase) {
    return { matched: false, targetField: null };
  }

  let targetField: string | null = pendingField ?? null;
  if (/\b(?:pickup\s+)?(?:address|location)\b|पता|చిరునామా|అడ్రస్|పికప్/i.test(lower)) {
    targetField = 'pickupAddress';
  } else if (/\b(?:preparation|prep|prepared)\b|तैयार|తయారు/i.test(lower)) {
    targetField = 'preparedAt';
  } else if (/\b(?:available|availability|expiry|until)\b|उपलब्ध|అందుబాటు/i.test(lower)) {
    targetField = 'availableUntil';
  } else if (/\b(?:quantity|amount)\b|मात्रा|పరిమాణం/i.test(lower)) {
    targetField = 'quantity';
  } else if (/\b(?:food\s+)?category\b|श्रेणी|వర్గం/i.test(lower)) {
    targetField = 'foodCategory';
  } else if (/\b(?:food\s+)?item(?:\s+name)?\b|खाद्य|वस्तु|పదార్థం|వస్తువు/i.test(lower)) {
    targetField = 'itemName';
  }

  return { matched: true, targetField };
}

export function isSubmissionRequest(message: string): boolean {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  // Questions or negative instructions about submission stay FORM_SUBMISSION_GUIDANCE / GENERAL_QUERY
  if (
    /\?\s*$/.test(trimmed) ||
    /^(?:what|how|where|when|why|can|could|will|would|did|does|is|are)\b/i.test(
      lower
    ) ||
    /\b(?:do\s+not|don't|not\s+ready\s+to)\s+(?:submit|publish)\b/i.test(lower) ||
    /मत\s*(?:करो|करना)|नहीं\s*सबमिट|कैसे\s*सबमिट|कर\s*दिया\s*क्या/i.test(trimmed) ||
    /చేయవద్దు|చేయొద్దు|వద్దు|ఎలా\s*సబ్మిట్|చేసావా|చేశావా|అయిందా/i.test(trimmed)
  ) {
    return false;
  }

  return (
    /\b(?:(?:go\s+)?ahead\s+(?:and\s+)?(?:publish|submit)(?:ed)?|publish\s+(?:the\s+|this\s+|my\s+)?(?:food\s+)?(?:offer|order|donation|need|form|it)|published\s+(?:the\s+|this\s+|my\s+)?(?:food\s+)?(?:offer|order|donation|need|form|it)|submit\s+(?:the\s+|this\s+|my\s+)?(?:food\s+)?(?:offer|order|donation|need|form|it)|submit\s+now|please\s+submit|everything\s+(?:looks|is)\s+(?:good|correct|fine|right)[,.\s]+(?:please\s+)?(?:submit|publish)|i\s*(?:'m|\s+am)?\s+ready\s+to\s+submit|finish\s+(?:the\s+|this\s+|my\s+)?(?:form|offer|donation)|post\s+(?:the\s+|this\s+|my\s+)?(?:food\s+)?(?:offer|order))\b/i.test(
      lower
    ) ||
    /(?:(?:फ\u093C?|फ़)ॉर्म|ऑर्डर|दान|ऑफर)?\s*(?:सबमिट|पब्लिश)\s*(?:करो|करें|कर\s*दो|कर\s*दीजिए|कर\s*दीजिये|कीजिए)/i.test(
      trimmed
    ) ||
    /(?:ఫా[ర]?మ్|ఆఫర్|ఆర్డర్|దానం)?\s*(?:సబ్మిట్|పబ్లిష్)\s*(?:చేయు|చేయి|చెయ్యి|చేయండి|చెయ్యండి|చేయ్|చెయ్|చేయాలి)/i.test(
      trimmed
    ) ||
    /సమర్పించు|సమర్పించండి|దాఖలు\s*(?:చేయు|చేయి|చెయ్యి|చేయండి)/i.test(trimmed)
  );
}

export function isExplicitCorrectionOrContrast(message: string): boolean {
  const trimmed = message.trim();
  return (
    /\b(i\s+forgot|the\s+correct\s+time|no,\s+the\s+correct|actually[,\s]+it\s+was|not\s+(?:\d+|[a-z]+)\s+(?:kg|kgs|meals|plates|am|pm)[\s,]+(?:but|make\s+it))\b/i.test(
      trimmed
    ) ||
    /మర్చిపోయాను|నిజానికి|కాదు|కాకుండా|సరిచేయి|తయారు\s*చే[సశ]ాము/i.test(trimmed) ||
    /भूल\s*गया|भूल\s*गई|असल\s*में|सही\s*समय|नहीं[, ]*(?:सही|बल्कि)|तैयार\s*हुआ\s*था/i.test(
      trimmed
    )
  );
}

export function isEditRequest(message: string): boolean {
  const trimmed = message.trim().toLowerCase();
  if (/^(let me edit|edit|modify|change something|बदलना|మార్చాలి)[!.\s]*$/i.test(trimmed)) {
    return true;
  }
  if (
    /\b(change|update|modify|edit|set|extend|make it|actually|instead|replace|correct|forgot)\b|बदल|कर दो|अपडेट|भूल\s*गय|असल\s*में|सही\s*समय|మార్చ|మార్చు|మర్చిపోయ|నిజానికి|కాదు|బదులు/i.test(
      trimmed
    )
  ) {
    return true;
  }
  // Natural field-value statements during an active/populated draft:
  // e.g. "Preparation time was 8 AM.", "Available until 6 PM.", "Pickup address is Vijayawada"
  return /\b(preparation\s*time|prep\s+time|prepared\s+(at|around|today|tomorrow)|prepare\s+(today|tomorrow)|cooked\s+(at|around|today|tomorrow)|available\s+(until|till|before|for|today|tomorrow)|availability|expiry|pickup\s+address|address\s+(is|was|at|to)|quantity\s+(is|was|to)|item\s+(is|was|to))\b|तैयार\s*(?:समय|हुआ)|उपलब्ध|पता\s*(?:बदलकर|कर)|తయారీ\s*సమయం|తయారు\s*చే[సశ]ాము|అందుబాటులో|చిరునామా|అడ్రస్/i.test(
    trimmed
  );
}

export function isGeneralQuestionOrGuidance(message: string): {
  kind: 'GENERAL_QUERY' | 'DONATION_GUIDANCE' | 'FORM_SUBMISSION_GUIDANCE' | null;
} {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  if (
    /\b(how (do|can) i submit|where is (the )?submit|did you submit|already submitted|what happens (?:after|when|if) (?:i )?submit)\b/i.test(
      lower
    ) ||
    /कैसे\s*सबमिट|सबमिट\s*करने\s*के\s*बाद|सबमिट\s*बटन/i.test(trimmed) ||
    /సబ్మిట్\s*చేసిన\s*తర్వాత|సమర్పించిన\s*తర్వాత|ఎలా\s*సబ్మిట్/i.test(trimmed)
  ) {
    return { kind: 'FORM_SUBMISSION_GUIDANCE' };
  }

  // Informational guidance even when items/quantities are mentioned:
  // e.g. "I have 5 kg cooked rice. What can I do?", "నా దగ్గర 10 కేజీల బిర్యానీ ఉంది నేనేం చేయగలను"
  if (
    /\b(what can i do|what should i do|what can i donate|how can (i|we|donors?|restaurants?|institutions?) donate|how does .* donate|can i donate)\b/i.test(
      lower
    ) ||
    /क्या कर सकता|क्या कर सकती|क्या करूँ|क्या दान कर सकता|कैसे दान कर|ఏమి చేయగలను|నేనేం చేయగలను|ఏం చేయగలను|ఏం చేయాలి|ఎలా దానం చేయాలి/i.test(
      trimmed
    )
  ) {
    return { kind: 'DONATION_GUIDANCE' };
  }

  // General platform questions: "What is HRIDAYA?", "What is smart matching?", "How does HRIDAYA work?"
  if (
    /\b(what is|how does|who can|why use|tell me (what|about)|explain)\b/i.test(lower) ||
    /स्मार्ट मैचिंग|हृदया क्या है|స్మార్ట్ మ్యాచింగ్|హృదయ అంటే/i.test(trimmed)
  ) {
    return { kind: 'GENERAL_QUERY' };
  }

  return { kind: null };
}

export function isCreateOrFillDonationIntent(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b(i\s+(?:want|would\s+like|need|wish)\s+to\s+(?:donate|offer)|want\s+to\s+(?:donate|offer)|like\s+to\s+(?:donate|offer)|need\s+to\s+(?:donate|offer)|(?:create|make)\s+(?:a\s+)?(?:new\s+)?(?:donation|food\s+offer)|(?:donate|offer)\s+\d+|fill\s+(?:the|my)\s+(?:donation|offer|need|form)|prepare\s+(?:the|my)\s+(?:donation|offer|need|form)|on\s+your\s+own|by\s+yourself|auto[\s-]?fill|publish\s+(?:a\s+)?surplus|create\s+(?:a\s+)?need)\b/i.test(
      lower
    ) ||
    /दान करना चाहता|दान करना चाहती|दान करना है|दान करूँ|(?:फ\u093C?|फ़)ॉर्म भर|देना चाहता|देना चाहती/i.test(
      message
    ) ||
    /దానం చేయాలనుకుంటున్నాను|దానం చేయాలని\s*ఉంది|దానం చేయాలి|ఇవ్వాలనుకుంటున్నాను|ఫా[ర]?మ్\s*నింప/i.test(
      message
    )
  );
}

export function inferTargetFormIdForRole(
  message: string,
  role: UserRole,
  activeFormId?: string | null
): string | null {
  const lower = message.toLowerCase();
  if (role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE') {
    if (
      role === 'DONOR' &&
      /\b(celebrate|birthday|anniversary|festival|occasion|remembrance)\b|जन्मदिन|పుట్టినరోజు/i.test(
        lower
      )
    ) {
      return 'donor_celebrate_occasion';
    }
    return 'donor_direct_offer';
  }
  if (role === 'RESTAURANT_REPRESENTATIVE') {
    return 'restaurant_food_offer';
  }
  if (role === 'INSTITUTION_REPRESENTATIVE') {
    return 'institution_create_need';
  }
  return activeFormId ?? null;
}

/**
 * Classifies EVERY incoming user message independently before consulting active draft state.
 * Navigation, history, tracking, general queries, and cancellation always interrupt active drafts.
 */
export function classifyMessageIntent(params: {
  message: string;
  role: UserRole;
  draftSession: DraftSessionState;
  activeFormId?: string | null;
  clientAction?: ClientChatAction;
}): ClassifiedIntent {
  const { message, role, draftSession, activeFormId, clientAction } = params;

  // 1. Explicit UI button actions
  if (clientAction === 'AUTO_INIT_FORM') {
    return {
      category: 'FILL_FORM',
      interruptsActiveDraft: false,
      targetFormId:
        activeFormId ??
        draftSession.formId ??
        inferTargetFormIdForRole(message, role, activeFormId),
    };
  }
  if (clientAction === 'CONFIRM_RESET_DRAFT') {
    return {
      category: 'OTHER_APPLICATION_ACTION',
      interruptsActiveDraft: true,
      targetFormId: activeFormId ?? draftSession.formId ?? null,
    };
  }
  if (clientAction === 'CONFIRM_FILL' || clientAction === 'CONFIRM_SWITCH') {
    return {
      category: 'FORM_CONFIRMATION',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId,
    };
  }
  if (clientAction === 'CANCEL_DRAFT') {
    return {
      category: 'FORM_CANCELLATION',
      interruptsActiveDraft: true,
      targetFormId: null,
    };
  }
  if (clientAction === 'EDIT_DRAFT') {
    return {
      category: 'UPDATE_FORM',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId,
    };
  }

  // 2. Explicit cancellation always interrupts active draft
  if (isExplicitCancellation(message)) {
    return {
      category: 'FORM_CANCELLATION',
      subIntent: 'CANCEL_OR_EXIT',
      interruptsActiveDraft: true,
      targetFormId: null,
    };
  }

  // 2.5. User explicitly asks to return/resume an existing suspended draft
  if (
    draftSession.formId &&
    Object.keys(draftSession.collectedValues ?? {}).length > 0 &&
    isResumeDraftRequest(message)
  ) {
    return {
      category: 'CREATE_DONATION',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId,
      resumesDraft: true,
    };
  }

  // 2.6. User accepts DONATION_GUIDANCE offer ("Yes", "Yes, open it.", "Yes, open the form.") -> transfer guidance draft
  if (
    draftSession.status === 'GUIDANCE_OFFERED' &&
    isAffirmativeConfirmation(message)
  ) {
    return {
      category: 'CREATE_DONATION',
      interruptsActiveDraft: false,
      targetFormId:
        draftSession.formId ??
        inferTargetFormIdForRole(message, role, activeFormId),
      resumesDraft: true,
    };
  }

  // 3. Explicit navigation / history / tracking ALWAYS takes priority over active draft
  const nav = matchExplicitNavigation(message, role);
  if (nav) {
    return {
      category: nav.category,
      subIntent: 'NAVIGATION',
      interruptsActiveDraft: true,
      navigationMatch: nav.match,
    };
  }

  // 4. General questions & guidance ALWAYS interrupt active draft (no form hijacking)
  const questionCheck = isGeneralQuestionOrGuidance(message);
  if (questionCheck.kind) {
    return {
      category: questionCheck.kind,
      subIntent: 'GENERAL_QUESTION',
      interruptsActiveDraft: true,
    };
  }

  // 5. Explicit submission/publish request ("Publish the food order.", "Go ahead and submit it.", etc.)
  // Never treated as an address or field value!
  if (isSubmissionRequest(message)) {
    return {
      category: 'SUBMISSION_REQUEST',
      subIntent: 'SUBMISSION_REQUEST',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId ?? activeFormId ?? null,
    };
  }

  // 6. Explicit keep-existing-value instruction ("Keep it as it is", "Leave the existing address unchanged.")
  const hasDraftOrForm = Boolean(draftSession.formId || activeFormId);
  if (hasDraftOrForm) {
    const keepCheck = detectKeepExistingValueIntent(
      message,
      draftSession.pendingField ?? null
    );
    if (keepCheck.matched) {
      return {
        category: 'KEEP_EXISTING_VALUE',
        subIntent: 'KEEP_EXISTING_VALUE',
        interruptsActiveDraft: false,
        targetFormId: draftSession.formId ?? activeFormId ?? null,
        keepTargetField: keepCheck.targetField,
      };
    }
  }

  // 7. Confirmation when awaiting user confirmation to populate (or confirm an uncertain field value)
  if (
    (draftSession.status === 'READY_FOR_CONFIRMATION' ||
      (Array.isArray(draftSession.uncertainFields) &&
        draftSession.uncertainFields.length > 0)) &&
    isAffirmativeConfirmation(message)
  ) {
    return {
      category: 'FORM_CONFIRMATION',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId,
    };
  }

  // 7.5. Explicit correction / contrast override ("Actually it was 8 AM", "నేను మర్చిపోయాను అది ఐదు కాదు పది కేజీలు")
  if (hasDraftOrForm && isExplicitCorrectionOrContrast(message)) {
    return {
      category: 'UPDATE_FORM',
      subIntent: 'MODIFY_EXISTING_FIELD',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId ?? activeFormId ?? null,
    };
  }

  // 8. Explicit fill/create intent
  if (isCreateOrFillDonationIntent(message)) {
    const isFillRequest =
      /\b(fill|prepare|on your own|by yourself|auto[\s-]?fill)\b|फ़ॉर्म भर|ఫారమ్ నింప/i.test(
        message
      );
    return {
      category: isFillRequest ? 'FILL_FORM' : 'CREATE_DONATION',
      interruptsActiveDraft: false,
      targetFormId: inferTargetFormIdForRole(message, role, activeFormId),
    };
  }

  // 9. Update active draft if user asks to change/modify a field or states a field value
  if (hasDraftOrForm && isEditRequest(message)) {
    return {
      category: 'UPDATE_FORM',
      subIntent: 'MODIFY_EXISTING_FIELD',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId ?? activeFormId ?? null,
    };
  }

  // 10. If draft is actively collecting and message looks like a direct answer (not a new topic)
  const hasQuestionMark = /\?\s*$/.test(message.trim());
  const looksLikeGreeting =
    /^(hi|hello|hey|namaste|namaskaram|good morning|good evening|thanks|thank you)\b|नमस्ते|నమస్కారం/i.test(
      message.trim()
    );
  if (
    (draftSession.status === 'COLLECTING' || draftSession.status === 'FORM_READY') &&
    draftSession.formId &&
    !hasQuestionMark &&
    !looksLikeGreeting
  ) {
    return {
      category: 'FILL_FORM',
      subIntent: draftSession.pendingField
        ? 'ANSWER_PENDING_QUESTION'
        : 'CLARIFICATION',
      interruptsActiveDraft: false,
      targetFormId: draftSession.formId,
    };
  }

  return {
    category: 'GENERAL_QUERY',
    subIntent: hasQuestionMark ? 'GENERAL_QUESTION' : 'CLARIFICATION',
    interruptsActiveDraft: false,
  };
}

const LOCALIZED_NAV_LABELS: Record<
  string,
  { hi: string; te: string }
> = {
  'donation history': { hi: 'दान इतिहास', te: 'విరాళాల చరిత్ర' },
  'create food offer': { hi: 'फ़ूड ऑफ़र फ़ॉर्म', te: 'ఫుడ్ ఆఫర్ ఫారమ్' },
  'food donations': { hi: 'फ़ूड दान', te: 'ఫుడ్ విరాళాలు' },
  'my donations': { hi: 'मेरे दान', te: 'నా విరాళాలు' },
  'delivery updates': { hi: 'डिलीवरी अपडेट', te: 'డెలివరీ అప్‌డేట్‌లు' },
  'create new need': { hi: 'नई आवश्यकता फ़ॉर्म', te: 'కొత్త అవసరం ఫారమ్' },
  'institutional requirements': { hi: 'संस्था की आवश्यकताएं', te: 'సంస్థ అవసరాలు' },
  'search requests': { hi: 'अनुरोध खोज', te: 'అభ్యర్థనల శోధన' },
  'explore available requests': { hi: 'उपलब्ध अनुरोध', te: 'అందుబాటులో ఉన్న అవసరాలు' },
  'community drives': { hi: 'कम्युनिटी ड्राइव', te: 'కమ్యూనిటీ డ్రైవ్‌లు' },
  'Celebrate with Purpose': { hi: 'सेलिब्रेट विद पर्पज़', te: 'సెలబ్రేట్ విత్ పర్పస్' },
  'verification status': { hi: 'सत्यापन स्थिति', te: 'ధృవీకరణ స్థితి' },
  profile: { hi: 'प्रोफ़ाइल', te: 'ప్రొఫైల్' },
  'institution dashboard': { hi: 'संस्था डैशबोर्ड', te: 'సంస్థ డ్యాష్‌బోర్డ్' },
  'restaurant dashboard': { hi: 'रेस्टोरेंट डैशबोर्ड', te: 'రెస్టారెంట్ డ్యాష్‌బోర్డ్' },
  dashboard: { hi: 'डैशबोर्ड', te: 'డ్యాష్‌బోర్డ్' },
  'donation form': { hi: 'दान फ़ॉर्म', te: 'డొనేషన్ ఫారమ్' },
};

export function getNavigationResponseText(params: {
  language: ChatbotLanguage;
  match: NavigationMatch;
}): string {
  const { language, match } = params;
  if (!match.authorized) {
    if (language === 'hi') {
      return 'आपकी वर्तमान भूमिका के साथ आपको उस पृष्ठ तक पहुँचने की अनुमति नहीं है।';
    }
    if (language === 'te') {
      return 'మీ ప్రస్తుత ఖాతా పాత్రతో ఆ పేజీని యాక్సెస్ చేయడానికి మీకు అనుమతి లేదు.';
    }
    return 'You do not have permission to access that page with your current account role.';
  }

  if (language === 'hi') {
    const hiLabel = LOCALIZED_NAV_LABELS[match.label]?.hi ?? match.label;
    return `ठीक है, मैं आपको ${hiLabel} पर ले जा रहा हूँ।`;
  }
  if (language === 'te') {
    const teLabel = LOCALIZED_NAV_LABELS[match.label]?.te ?? match.label;
    return `సరే, నేను మిమ్మల్ని మీ ${teLabel} పేజీకి తీసుకెళ్తున్నాను.`;
  }
  return `I'll take you to your ${match.label}.`;
}
