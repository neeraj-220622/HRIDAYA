/**
 * Deterministic multilingual number-word, quantity/unit, and contrast-clause parser
 * for English, Telugu, and Hindi.
 * Supports cardinals, decimal half expressions (e.g., రెండున్నర = 2.5, ढाई = 2.5),
 * Arabic numerals, and correction contrasts ("X కాదు Y", "not X but Y", "X नहीं Y").
 */

const ENGLISH_UNITS_MAP: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

const TELUGU_EXACT_NUMBERS: ReadonlyArray<[string, number]> = [
  ['రెండున్నర', 2.5],
  ['మూడున్నర', 3.5],
  ['నాలుగున్నర', 4.5],
  ['అయిదున్నర', 5.5],
  ['ఐదున్నర', 5.5],
  ['ఆరున్నర', 6.5],
  ['ఏడున్నర', 7.5],
  ['ఎనిమిదిన్నర', 8.5],
  ['తొమ్మిదిన్నర', 9.5],
  ['పదిన్నర', 10.5],
  ['ఒకటిన్నర', 1.5],
  ['ఒక్కటిన్నర', 1.5],
  ['పదకొండు', 11],
  ['పన్నెండు', 12],
  ['పదమూడు', 13],
  ['పద్నాలుగు', 14],
  ['పదిహేను', 15],
  ['పదహారు', 16],
  ['పదిహేడు', 17],
  ['పద్దెనిమిది', 18],
  ['పంతొమ్మిది', 19],
  ['ఇరవై', 20],
  ['ముప్పై', 30],
  ['నలభై', 40],
  ['యాభై', 50],
  ['అరవై', 60],
  ['డెబ్బై', 70],
  ['ఎనభై', 80],
  ['తొంభై', 90],
  ['వంద', 100],
  ['నూరు', 100],
  ['తొమ్మిది', 9],
  ['పది', 10],
  ['ఎనిమిది', 8],
  ['ఏడు', 7],
  ['ఆరు', 6],
  ['అయిదు', 5],
  ['ఐదు', 5],
  ['నాలుగు', 4],
  ['మూడు', 3],
  ['రెండు', 2],
  ['ఒకటి', 1],
  ['ఒక్కటి', 1],
  ['ఒక్క', 1],
  ['ఒక', 1],
  ['అర', 0.5],
  ['సున్నా', 0],
];

const HINDI_EXACT_NUMBERS: ReadonlyArray<[string, number]> = [
  ['पंद्रह', 15],
  ['पन्द्रह', 15],
  ['ग्यारह', 11],
  ['बारह', 12],
  ['तेरह', 13],
  ['चौदह', 14],
  ['सोलह', 16],
  ['सत्रह', 17],
  ['अठारह', 18],
  ['अट्ठारह', 18],
  ['उन्नीस', 19],
  ['पच्चीस', 25],
  ['पैंतीस', 35],
  ['पैंतालीस', 45],
  ['पचपन', 55],
  ['पैंसठ', 65],
  ['पचहत्तर', 75],
  ['पचासी', 85],
  ['पचानवे', 95],
  ['बीस', 20],
  ['तीस', 30],
  ['चालीस', 40],
  ['पचास', 50],
  ['साठ', 60],
  ['सत्तर', 70],
  ['अस्सी', 80],
  ['नब्बे', 90],
  ['सौ', 100],
  ['ढाई', 2.5],
  ['डेढ़', 1.5],
  ['डेढ', 1.5],
  ['आधा', 0.5],
  ['आधी', 0.5],
  ['पाँच', 5],
  ['पांच', 5],
  ['दस', 10],
  ['एक', 1],
  ['दो', 2],
  ['तीन', 3],
  ['चार', 4],
  ['छह', 6],
  ['छः', 6],
  ['छे', 6],
  ['सात', 7],
  ['आठ', 8],
  ['नौ', 9],
  ['शून्य', 0],
];

export const UNIT_TOKEN_SOURCE =
  'kgs|kg|kilograms?|kilo|grams?|gms|gm|g|litres?|liters?|l|packets?|packs?|boxes?|plates?|servings?|portions?|meals?|pieces?|pcs|sets?|kits?|units?|' +
  'किलोग्राम|किलो|किग्रा|ग्राम|लीटर|पैकेटों|पैकेट|प्लेट|थाली|' +
  'కిలోలు|కిలోల|కిలో|కేజీలు|కేజీల|కేజీ|కేజి|గ్రాములు|గ్రాముల|గ్రాము|లీటర్లు|లీటర్ల|లీటర్|ప్యాకెట్లు|ప్యాకెట్ల|ప్యాకెట్|ప్లేట్లు|ప్లేట్ల|ప్లేట్|మీల్స్|భోజనాలు';

/**
 * Extracts a numeric value from a single short phrase containing Arabic numerals
 * or Telugu / Hindi / English number words (including half-fractions like రెండున్నర / ढाई / साढ़े तीन).
 */
export function parseMultilingualNumberToken(rawToken: string): number | null {
  const cleaned = rawToken.trim().toLowerCase();
  if (!cleaned) return null;

  // 1. Arabic numeral (integer or decimal)
  const numericOnly = cleaned.match(/^(-?\d+(?:\.\d+)?)$/);
  if (numericOnly) {
    const val = Number(numericOnly[1]);
    return Number.isFinite(val) ? val : null;
  }

  // 2. Hindi "साढ़े <n>" (n + 0.5), "सवा <n>" (n + 0.25)
  const sadheMatch = cleaned.match(/^(?:साढ़े|साढे)\s+(.+)$/i);
  if (sadheMatch) {
    const base = parseMultilingualNumberToken(sadheMatch[1]);
    if (base !== null && base >= 1) return base + 0.5;
  }

  // 3. Compound Telugu "<tens> <units>" (e.g., ఇరవై ఐదు = 25)
  const teParts = cleaned.split(/\s+/);
  if (teParts.length === 2) {
    const tFirst = TELUGU_EXACT_NUMBERS.find(([w]) => w === teParts[0])?.[1];
    const tSecond = TELUGU_EXACT_NUMBERS.find(([w]) => w === teParts[1])?.[1];
    if (
      tFirst !== undefined &&
      tSecond !== undefined &&
      tFirst >= 20 &&
      tFirst < 100 &&
      tSecond > 0 &&
      tSecond < 10
    ) {
      return tFirst + tSecond;
    }
  }

  // 4. Exact Telugu word / compound fraction word
  for (const [word, val] of TELUGU_EXACT_NUMBERS) {
    if (cleaned === word) return val;
  }

  // 5. Exact Hindi word
  for (const [word, val] of HINDI_EXACT_NUMBERS) {
    if (cleaned === word) return val;
  }

  // 6. English number words ("five", "twenty five", "two and a half", "half")
  if (cleaned === 'half') return 0.5;
  const enHalf = cleaned.match(/^([a-z]+)\s+and\s+(?:a\s+)?half$/);
  if (enHalf && ENGLISH_UNITS_MAP[enHalf[1]] !== undefined) {
    return ENGLISH_UNITS_MAP[enHalf[1]] + 0.5;
  }
  if (ENGLISH_UNITS_MAP[cleaned] !== undefined) {
    return ENGLISH_UNITS_MAP[cleaned];
  }
  if (teParts.length === 2) {
    const e1 = ENGLISH_UNITS_MAP[teParts[0]];
    const e2 = ENGLISH_UNITS_MAP[teParts[1]];
    if (e1 !== undefined && e2 !== undefined && e1 >= 20 && e2 < 10) {
      return e1 + e2;
    }
  }

  return null;
}

const ALL_NUMBER_WORDS_SORTED: readonly string[] = Array.from(
  new Set([
    ...TELUGU_EXACT_NUMBERS.map(([w]) => w),
    ...HINDI_EXACT_NUMBERS.map(([w]) => w),
    ...Object.keys(ENGLISH_UNITS_MAP),
    'half',
  ])
).sort((a, b) => b.length - a.length);

const ESCAPED_NUMBER_WORDS = ALL_NUMBER_WORDS_SORTED.map((w) =>
  w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
).join('|');

export const NUMBER_EXPR_SOURCE =
  `(?:-?\\d+(?:\\.\\d+)?|(?:साढ़े|साढे)\\s+(?:${ESCAPED_NUMBER_WORDS})|(?:ఇరవై|ముప్పై|నలభై|యాభై|అరవై|డెబ్బై|ఎనభై|తొంభై)\\s+(?:ఒకటి|రెండు|మూడు|నాలుగు|ఐదు|అయిదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది)|(?:${ESCAPED_NUMBER_WORDS})(?:\\s+and\\s+(?:a\\s+)?half)?)`;

/**
 * If a sentence expresses a negative contrast/correction (e.g. "ఐదు కేజీల బిర్యానీ కాదు పది కేజీల బిర్యానీ",
 * "not 5 kg but 10 kg", "5 किलो नहीं 10 किलो"), returns ONLY the affirmative replacement segment after
 * the contrast marker so the rejected value is never extracted as the final quantity or time.
 */
export function extractAffirmativeReplacementSegment(message: string): {
  textForExtraction: string;
  hadContrast: boolean;
  rejectedLeftSide?: string;
} {
  const contrastPatterns: RegExp[] = [
    // English: "not 5 kg[,] but 10 kg" or "not 7 AM[,] it's 8 AM"
    /(?:^|[,;.\s])(?:actually\s+)?not\s+(.+?)(?:\s*,\s*|\s+(?:but|it(?:'s|\s+is|\s+was)|rather|make\s+it|change\s+(?:it\s+)?to)\s+)(.+)$/i,
    // Telugu: "<rejected> కాదు [అది] <replacement>" / "<rejected> కాకుండా <replacement>"
    /(.+?)\s+(?:కాదు|కాకుండా|బదులుగా)(?:[,.\s]+(?:అది|నిజానికి|ఇది))?\s+(.+)$/iu,
    // Hindi: "<rejected> नहीं[,] [बल्कि] <replacement>" / "<rejected> के बजाय <replacement>"
    /(.+?)\s+(?:नहीं(?:\s*,?\s*बल्कि)?|के\s+बजाय)(?:[,.\s]+(?:यह|असल\s+में))?\s+(.+)$/iu,
  ];

  for (const re of contrastPatterns) {
    const m = message.match(re);
    if (m) {
      const left = (m[1] ?? '').trim();
      const right = (m[2] ?? '').trim();
      if (right.length >= 2) {
        return {
          textForExtraction: right,
          hadContrast: true,
          rejectedLeftSide: left,
        };
      }
    }
  }

  return { textForExtraction: message, hadContrast: false };
}

export interface ExtractedQuantityMatch {
  quantity: number;
  rawUnit?: string;
  matchedText: string;
  afterUnitText: string;
}

/**
 * Extracts explicit quantity + optional unit from Arabic numerals or Telugu/Hindi/English number words,
 * safely ignoring clock times ("7 AM", "7 గంటలకు", "7 बजे"), dates ("2026-12-16"), and temperatures ("65°C").
 */
export function extractMultilingualQuantityAndUnit(params: {
  message: string;
  allowBareNumber?: boolean;
}): ExtractedQuantityMatch | null {
  const { textForExtraction } = extractAffirmativeReplacementSegment(params.message);

  // Strip ISO dates & explicit clock times / temperatures before looking for quantity expressions
  const sanitized = textForExtraction
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\b/g, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, ' ')
    .replace(
      /(?:(?:ఉదయం|పొద్దున|మధ్యాహ్నం|సాయంత్రం|రాత్రి|మార్నింగ్|ఈవెనింగ్|నైట్|ఆఫ్టర్‌నూన్)\s*)?(?:\d{1,2}|ఒకటి|రెండు|మూడు|నాలుగు|ఐదు|అయిదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది|పది|పదకొండు|పన్నెండు)\s*గంటల?(?:కు|కి|వరకు)?/giu,
      ' '
    )
    .replace(
      /(?:(?:सुबह|दोपहर|शाम|रात)\s*)?(?:\d{1,2}|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|ग्यारह|बारह)\s*बजे/giu,
      ' '
    )
    .replace(/-?\d+(?:\.\d+)?\s*(?:°\s*c|deg(?:rees?)?|celsius)/gi, ' ');

  // 1. Quantity + explicit unit (highest confidence)
  const qtyWithUnitRe = new RegExp(
    `(?:^|[\\s,;(\"'“])(${NUMBER_EXPR_SOURCE})\\s*(${UNIT_TOKEN_SOURCE})(?=$|[\\s,.;?!)\"'”]|[\u0C00-\u0C7F\u0900-\u097F])`,
    'iu'
  );
  const unitMatch = sanitized.match(qtyWithUnitRe);
  if (unitMatch && unitMatch[1] && unitMatch[2]) {
    const parsedNum = parseMultilingualNumberToken(unitMatch[1]);
    if (parsedNum !== null) {
      const idx = (unitMatch.index ?? 0) + unitMatch[0].length;
      return {
        quantity: parsedNum,
        rawUnit: unitMatch[2].trim().toLowerCase(),
        matchedText: unitMatch[0].trim(),
        afterUnitText: sanitized.slice(idx).trim(),
      };
    }
  }

  // 2. Explicit quantity keyword without unit ("change quantity to 15", "donate 15 story books", "పరిమాణం పది")
  const explicitQtyRe = new RegExp(
    `(?:quantity(?:\\s+to|\\s+is|\\s*[:=])?|make\\s+it|change(?:\\s+(?:the\\s+)?(?:quantity|amount|it))?\\s+to|donate|offer|मात्रा(?:\\s+बदलकर)?|పరిమాణం)\\s*(${NUMBER_EXPR_SOURCE})`,
    'iu'
  );
  const explicitMatch = sanitized.match(explicitQtyRe);
  if (explicitMatch && explicitMatch[1]) {
    const parsedNum = parseMultilingualNumberToken(explicitMatch[1]);
    if (parsedNum !== null) {
      return {
        quantity: parsedNum,
        matchedText: explicitMatch[0].trim(),
        afterUnitText: '',
      };
    }
  }

  // 3. Bare number/number-word reply when actively answering a quantity prompt
  if (params.allowBareNumber) {
    const bareTrimmed = sanitized.replace(/[.।?!,\s]+$/g, '').trim();
    const parsedBare = parseMultilingualNumberToken(bareTrimmed);
    if (parsedBare !== null) {
      return {
        quantity: parsedBare,
        matchedText: bareTrimmed,
        afterUnitText: '',
      };
    }
  }

  return null;
}

/**
 * Replaces Telugu/Hindi number words occurring immediately before `గంటలకు` or `बजे`
 * with their Arabic numeral equivalent so time expressions like "ఎనిమిది గంటలకు"
 * or "आठ बजे" resolve identically to "8 గంటలకు" / "8 बजे".
 */
export function normalizeIndicHourWordsInTimeText(text: string): string {
  const teHourWords: ReadonlyArray<[string, number]> = [
    ['పన్నెండు', 12],
    ['పదకొండు', 11],
    ['పది', 10],
    ['తొమ్మిది', 9],
    ['ఎనిమిది', 8],
    ['ఏడు', 7],
    ['ఆరు', 6],
    ['అయిదు', 5],
    ['ఐదు', 5],
    ['నాలుగు', 4],
    ['మూడు', 3],
    ['రెండు', 2],
    ['ఒకటి', 1],
    ['ఒక', 1],
  ];
  const hiHourWords: ReadonlyArray<[string, number]> = [
    ['बारह', 12],
    ['ग्यारह', 11],
    ['दस', 10],
    ['नौ', 9],
    ['आठ', 8],
    ['सात', 7],
    ['छह', 6],
    ['छः', 6],
    ['पाँच', 5],
    ['पांच', 5],
    ['चार', 4],
    ['तीन', 3],
    ['दो', 2],
    ['एक', 1],
  ];

  let out = text;
  for (const [word, num] of teHourWords) {
    out = out.replace(
      new RegExp(`${word}(?=\\s*గంటల?)`, 'giu'),
      String(num)
    );
  }
  for (const [word, num] of hiHourWords) {
    out = out.replace(new RegExp(`${word}(?=\\s*बजे)`, 'giu'), String(num));
  }
  return out;
}
