import {
  extractAffirmativeReplacementSegment,
  normalizeIndicHourWordsInTimeText,
} from './numberParser';

export const DEFAULT_CHATBOT_TIMEZONE = 'Asia/Kolkata';

export interface ZonedDateTimeParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
}

export interface ParsedSingleDateTime {
  isoLocal: string; // YYYY-MM-DDTHH:mm
  label: string;
  epochMs: number;
}

export interface DateTimeExtractionResult {
  preparedAt?: ParsedSingleDateTime;
  availableUntil?: ParsedSingleDateTime;
  preparedAtError?: string;
  availableUntilError?: string;
  ambiguousTarget?: boolean;
  strippedMessage: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

export function resolveSafeTimeZone(requested?: string | null): string {
  const candidate = requested?.trim();
  if (candidate) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate });
      return candidate;
    } catch {
      // Invalid IANA timezone string falls back safely
    }
  }
  return DEFAULT_CHATBOT_TIMEZONE;
}

export function getZonedParts(date: Date, timeZone: string): ZonedDateTimeParts {
  const tz = resolveSafeTimeZone(timeZone);
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const val = parts.find((p) => p.type === type)?.value;
    return val ? Number(val) : 0;
  };
  let hour = read('hour');
  if (hour === 24) hour = 0;
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour,
    minute: read('minute'),
  };
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

function addDaysToCalendarDate(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

export function formatIsoLocalParts(parts: ZonedDateTimeParts): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function formatDateOnlyParts(
  year: number,
  month: number,
  day: number
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Converts wall-clock parts inside `timeZone` into exact UTC epoch milliseconds.
 * Accurate regardless of the Node process host timezone.
 */
export function zonedPartsToEpochMs(
  parts: ZonedDateTimeParts,
  timeZone: string
): number {
  const tz = resolveSafeTimeZone(timeZone);
  const desiredUtcWall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    0,
    0
  );
  let guess = desiredUtcWall;
  for (let i = 0; i < 3; i += 1) {
    const actualParts = getZonedParts(new Date(guess), tz);
    const actualUtcWall = Date.UTC(
      actualParts.year,
      actualParts.month - 1,
      actualParts.day,
      actualParts.hour,
      actualParts.minute,
      0,
      0
    );
    const diff = desiredUtcWall - actualUtcWall;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function parseIsoLocalInTimeZone(
  isoLocal: string,
  timeZone: string
): { parts: ZonedDateTimeParts; epochMs: number } | null {
  const m = isoLocal
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})$/);
  if (!m) return null;
  const parts: ZonedDateTimeParts = {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
  };
  if (
    !isValidCalendarDate(parts.year, parts.month, parts.day) ||
    parts.hour < 0 ||
    parts.hour > 23 ||
    parts.minute < 0 ||
    parts.minute > 59
  ) {
    return null;
  }
  return {
    parts,
    epochMs: zonedPartsToEpochMs(parts, timeZone),
  };
}

function parseExplicitDateFromFragment(
  fragment: string,
  nowParts: ZonedDateTimeParts
): { year: number; month: number; day: number; explicit: boolean } | null {
  // 1. ISO date YYYY-MM-DD (including before "T" in YYYY-MM-DDTHH:mm)
  const isoDate = fragment.match(/\b(\d{4})-(\d{2})-(\d{2})(?=\b|T|\s|$)/);
  if (isoDate) {
    const year = Number(isoDate[1]);
    const month = Number(isoDate[2]);
    const day = Number(isoDate[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return { year, month, day, explicit: true };
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY
  const dmy = fragment.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return { year, month, day, explicit: true };
  }

  // 3. "16 December 2026" or "16 Dec 2026"
  const dayMonthYear = fragment.match(
    /\b(\d{1,2})\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|sept|october|oct|november|nov|december|dec),?\s+(\d{4})\b/i
  );
  if (dayMonthYear) {
    const day = Number(dayMonthYear[1]);
    const month = MONTH_NAME_MAP[dayMonthYear[2].toLowerCase()];
    const year = Number(dayMonthYear[3]);
    if (!month || !isValidCalendarDate(year, month, day)) return null;
    return { year, month, day, explicit: true };
  }

  // 4. "December 16, 2026" or "Dec 16 2026"
  const monthDayYear = fragment.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|sept|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i
  );
  if (monthDayYear) {
    const month = MONTH_NAME_MAP[monthDayYear[1].toLowerCase()];
    const day = Number(monthDayYear[2]);
    const year = Number(monthDayYear[3]);
    if (!month || !isValidCalendarDate(year, month, day)) return null;
    return { year, month, day, explicit: true };
  }

  // 5. Relative: "day after tomorrow", "tomorrow", "today" (EN / HI / TE)
  if (/\bday\s+after\s+tomorrow\b|परसों|ఎల్లుండి/i.test(fragment)) {
    return {
      ...addDaysToCalendarDate(nowParts.year, nowParts.month, nowParts.day, 2),
      explicit: false,
    };
  }
  if (/\btomorrow\b|कल|రేపు/i.test(fragment)) {
    return {
      ...addDaysToCalendarDate(nowParts.year, nowParts.month, nowParts.day, 1),
      explicit: false,
    };
  }
  if (/\btoday\b|\btonight\b|आज|ఈరోజు|ఈ\s+రోజు|ఇవాళ|ఇవ్వాళ/i.test(fragment)) {
    return {
      year: nowParts.year,
      month: nowParts.month,
      day: nowParts.day,
      explicit: true,
    };
  }

  return null;
}

const TE_PERIOD_SRC =
  '(?:ఉదయం|పొద్దున|మార్నింగ్|మధ్యాహ్నం|ఆఫ్టర్‌నూన్|ఆఫ్టర్నూన్|సాయంత్రం|ఈవెనింగ్|రాత్రి|నైట్|అర్ధరాత్రి)';
const HI_PERIOD_SRC = '(?:सुबह|दोपहर|शाम|रात|आधी\\s*रात)';
const EN_PERIOD_SRC = '(?:morning|afternoon|evening|night|tonight|midnight)';

function normalizePeriodHour(
  rawH: number,
  minute: number,
  periodWord: string | undefined,
  targetRole: 'preparedAt' | 'availableUntil'
): { hour: number; minute: number; label: string; rolloverNextDay?: boolean } | null {
  if (rawH < 0 || rawH > 23 || minute < 0 || minute > 59) return null;
  let hour = rawH;
  let rolloverNextDay = false;
  const p = (periodWord ?? '').trim().toLowerCase();

  // Preserve explicit 24-hour input (13:00 - 23:59)
  if (rawH >= 13) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const dispH = hour % 12 === 0 ? 12 : hour % 12;
    return { hour, minute, label: `${dispH}:${pad(minute)} PM`, rolloverNextDay: false };
  }

  const isMorning = /^(?:ఉదయం|పొద్దున|మార్నింగ్|सुबह|morning)$/.test(p);
  const isAfternoon = /^(?:మధ్యాహ్నం|ఆఫ్టర్‌నూన్|ఆఫ్టర్నూన్|दोपहर|afternoon)$/.test(p);
  const isEvening = /^(?:సాయంత్రం|ఈవెనింగ్|शाम|evening)$/.test(p);
  const isNight = /^(?:రాత్రి|నైట్|అర్ధరాత్రి|रात|आधी\s*रात|night|tonight|midnight)$/.test(
    p
  );

  if (isMorning) {
    if (hour === 12) hour = 0;
  } else if (isAfternoon) {
    if (hour >= 1 && hour <= 7) hour += 12;
  } else if (isEvening) {
    if (hour >= 1 && hour <= 11) hour += 12;
  } else if (isNight) {
    if (hour >= 1 && hour <= 11) {
      hour += 12;
    } else if (hour === 12 || hour === 0) {
      hour = 0;
      rolloverNextDay = true;
    }
  } else if (hour >= 1 && hour <= 11 && targetRole === 'availableUntil') {
    hour += 12;
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const dispH = hour % 12 === 0 ? 12 : hour % 12;
  const mer = hour >= 12 ? 'PM' : 'AM';
  return {
    hour,
    minute,
    label: `${dispH}:${pad(minute)} ${mer}`,
    rolloverNextDay,
  };
}

function parseTimeFromFragment(
  fragment: string,
  targetRole: 'preparedAt' | 'availableUntil'
): { hour: number; minute: number; label: string; rolloverNextDay?: boolean } | null {
  // 1. Explicit AM/PM (e.g. "6 AM", "6:00 PM", "9:30 PM", "12:30pm")
  const ampm = fragment.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = ampm[2] ? Number(ampm[2]) : 0;
    const mer = ampm[3].toLowerCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      if (mer === 'pm' && hour < 12) hour += 12;
      if (mer === 'am' && hour === 12) hour = 0;
      const pad = (n: number) => String(n).padStart(2, '0');
      const rolloverNextDay =
        hour === 0 &&
        /(?:\btonight\b|\bmidnight\b|(?:today|ఈరోజు|ఈ\s*రోజు|ఇవాళ|ఇవ్వాళ|आज)\s*(?:night|రాత్రి|నైట్|रात))/i.test(
          fragment
        );
      return {
        hour,
        minute,
        label: `${ampm[1]}:${pad(minute)} ${mer.toUpperCase()}`,
        rolloverNextDay,
      };
    }
  }

  // 2. Period-aware Telugu / Hindi / English numeric time expressions BEFORE raw HH:mm
  // so "ఈరోజు రాత్రి 9:30" or "tonight 9:30" keeps night-period context instead of clamping to 09:30.
  const preNormalizedFragment = normalizeIndicHourWordsInTimeText(fragment);

  const teTimeWithSuffix = preNormalizedFragment.match(
    new RegExp(
      `(?:(${TE_PERIOD_SRC})\\s*)?(\\d{1,2})(?::(\\d{2}))?\\s*గంటల?(?:కు|కి|వరకు)?(?:\\s*(?:వరకు\\s*)?(${TE_PERIOD_SRC}))?`,
      'i'
    )
  );
  if (teTimeWithSuffix) {
    const period = teTimeWithSuffix[1] || teTimeWithSuffix[4];
    const parsed = normalizePeriodHour(
      Number(teTimeWithSuffix[2]),
      teTimeWithSuffix[3] ? Number(teTimeWithSuffix[3]) : 0,
      period,
      targetRole
    );
    if (parsed) return parsed;
  }

  const hiTimeWithSuffix = preNormalizedFragment.match(
    new RegExp(
      `(?:(${HI_PERIOD_SRC})\\s*)?(\\d{1,2})(?::(\\d{2}))?\\s*बजे(?:\\s*(?:के\\s*)?(${HI_PERIOD_SRC}))?`,
      'i'
    )
  );
  if (hiTimeWithSuffix) {
    const period = hiTimeWithSuffix[1] || hiTimeWithSuffix[4];
    const parsed = normalizePeriodHour(
      Number(hiTimeWithSuffix[2]),
      hiTimeWithSuffix[3] ? Number(hiTimeWithSuffix[3]) : 0,
      period,
      targetRole
    );
    if (parsed) return parsed;
  }

  // Period BEFORE numeric time (with or without :mm, with or without గంటల/बजे, e.g. "రాత్రి 9:30", "रात 9:30", "tonight 9:30")
  const periodBeforeTime = preNormalizedFragment.match(
    new RegExp(
      `(${TE_PERIOD_SRC}|${HI_PERIOD_SRC}|${EN_PERIOD_SRC})\\s*(?:at\\s+|में\\s+|को\\s+)?(\\d{1,2})(?::(\\d{2}))?(?![\\d/\\-])(?!\\s*(?:am|pm)\\b)`,
      'i'
    )
  );
  if (periodBeforeTime) {
    const parsed = normalizePeriodHour(
      Number(periodBeforeTime[2]),
      periodBeforeTime[3] ? Number(periodBeforeTime[3]) : 0,
      periodBeforeTime[1],
      targetRole
    );
    if (parsed) return parsed;
  }

  // Period AFTER numeric time (e.g. "9:30 రాత్రి వరకు", "6:30 in the evening", "9:30 रात तक")
  const periodAfterTime = preNormalizedFragment.match(
    new RegExp(
      `(?:^|[\\s,(])(\\d{1,2})(?::(\\d{2}))?(?![\\d/\\-])\\s*(?:in\\s+the\\s+|at\\s+|के\\s+|की\\s+)?(${TE_PERIOD_SRC}|${HI_PERIOD_SRC}|${EN_PERIOD_SRC})(?=\\s|$|[,.?!।]|వరకు|కు\\b|కి\\b|तक)`,
      'i'
    )
  );
  if (periodAfterTime) {
    const parsed = normalizePeriodHour(
      Number(periodAfterTime[1]),
      periodAfterTime[2] ? Number(periodAfterTime[2]) : 0,
      periodAfterTime[3],
      targetRole
    );
    if (parsed) return parsed;
  }

  // 3. Explicit 24-hour HH:mm without day-period qualifiers (e.g. "18:00", "21:30", "08:30", "T18:00")
  const h24 = fragment.match(/(?:\b|T)([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (h24) {
    const hour = Number(h24[1]);
    const minute = Number(h24[2]);
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      hour,
      minute,
      label: `${pad(hour)}:${pad(minute)}`,
    };
  }

  // 4. Standalone midnight without digits ("midnight", "అర్ధరాత్రి", "आधी रात")
  if (/\bmidnight\b|అర్ధరాత్రి|आधी\s*रात/i.test(fragment)) {
    return { hour: 0, minute: 0, label: '12:00 AM', rolloverNextDay: true };
  }

  // 5. Natural part-of-day tokens without explicit numbers (EN / HI / TE including English loanwords)
  if (/\bmorning\b|सुबह|ఉదయం|పొద్దున|మార్నింగ్/i.test(fragment)) {
    const hour = targetRole === 'preparedAt' ? 8 : 11;
    return {
      hour,
      minute: 0,
      label: targetRole === 'preparedAt' ? '8:00 AM' : '11:00 AM',
    };
  }
  if (/\bnoon\b/i.test(fragment)) {
    return { hour: 12, minute: 0, label: '12:00 PM' };
  }
  if (/\bafternoon\b|दोपहर|మధ్యాహ్నం|ఆఫ్టర్‌నూన్|ఆఫ్టర్నూన్/i.test(fragment)) {
    return { hour: 15, minute: 0, label: '3:00 PM' };
  }
  if (/\bevening\b|शाम|సాయంత్రం|ఈవెనింగ్/i.test(fragment)) {
    const hour = targetRole === 'preparedAt' ? 18 : 20;
    return {
      hour,
      minute: 0,
      label: targetRole === 'preparedAt' ? '6:00 PM' : '8:00 PM',
    };
  }
  if (/\b(?:night|tonight)\b|रात|రాత్రి|నైట్/i.test(fragment)) {
    return { hour: 22, minute: 0, label: '10:00 PM' };
  }

  return null;
}

function formatInvalidDateMessage(
  targetRole: 'preparedAt' | 'availableUntil',
  language: 'en' | 'hi' | 'te'
): string {
  if (language === 'te') {
    return targetRole === 'preparedAt'
      ? 'తయారు చేసిన సమయం కోసం ఇచ్చిన తేదీ చెల్లుబాటు కాదు. దయచేసి సరైన తేదీని తెలియజేయండి.'
      : 'అందుబాటులో ఉండే గడువు కోసం ఇచ్చిన తేదీ చెల్లుబాటు కాదు. దయచేసి సరైన తేదీని తెలియజేయండి.';
  }
  if (language === 'hi') {
    return targetRole === 'preparedAt'
      ? 'तैयारी के समय के लिए दी गई तारीख मान्य नहीं है। कृपया सही कैलेंडर तारीख बताएं।'
      : 'उपलब्धता समाप्ति के लिए दी गई तारीख मान्य नहीं है। कृपया सही कैलेंडर तारीख बताएं।';
  }
  return `That date for ${targetRole === 'preparedAt' ? 'preparation time' : 'availability expiry'} is not valid. Please provide a real calendar date.`;
}

function formatPastExpiryMessage(
  dateStr: string,
  timeLabel: string,
  language: 'en' | 'hi' | 'te'
): string {
  if (language === 'te') {
    return `అందుబాటులో ఉండే గడువు సమయం (${dateStr} ${timeLabel}) ఇప్పటికే గతించిపోయింది. దయచేసి భవిష్యత్తులోని తేదీ మరియు సమయాన్ని తెలియజేయండి.`;
  }
  if (language === 'hi') {
    return `उपलब्धता समाप्ति का समय (${dateStr} ${timeLabel}) बीत चुका है। कृपया भविष्य की तारीख और समय बताएं।`;
  }
  return `Available-until / expiry (${dateStr} at ${timeLabel}) must be in the future. Please share a future expiry date and time.`;
}

function resolveDateTimeFragment(params: {
  fragment: string;
  targetRole: 'preparedAt' | 'availableUntil';
  now: Date;
  nowParts: ZonedDateTimeParts;
  timeZone: string;
  language?: 'en' | 'hi' | 'te';
}): { parsed?: ParsedSingleDateTime; error?: string } {
  const { fragment, targetRole, now, nowParts, timeZone, language = 'en' } = params;

  const hasDateLike =
    /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|today|tonight|tomorrow|day\s+after\s+tomorrow|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b|आज|कल|परसों|ఈరోజు|ఈ\s+రోజు|ఇవాళ|ఇవ్వాళ|రేపు|ఎల్లుండి/i.test(
      fragment
    );
  const parsedDate = parseExplicitDateFromFragment(fragment, nowParts);

  if (hasDateLike && !parsedDate) {
    return {
      error: formatInvalidDateMessage(targetRole, language),
    };
  }

  const parsedTime = parseTimeFromFragment(fragment, targetRole);
  if (!parsedTime) {
    return {};
  }

  const dateToUse = parsedDate ?? {
    year: nowParts.year,
    month: nowParts.month,
    day: nowParts.day,
    explicit: false,
  };

  const resolvedDate = parsedTime.rolloverNextDay
    ? addDaysToCalendarDate(dateToUse.year, dateToUse.month, dateToUse.day, 1)
    : {
        year: dateToUse.year,
        month: dateToUse.month,
        day: dateToUse.day,
      };

  const parts: ZonedDateTimeParts = {
    year: resolvedDate.year,
    month: resolvedDate.month,
    day: resolvedDate.day,
    hour: parsedTime.hour,
    minute: parsedTime.minute,
  };
  const isoLocal = formatIsoLocalParts(parts);
  const epochMs = zonedPartsToEpochMs(parts, timeZone);

  if (targetRole === 'availableUntil' && epochMs <= now.getTime()) {
    return {
      error: formatPastExpiryMessage(
        formatDateOnlyParts(parts.year, parts.month, parts.day),
        parsedTime.label,
        language
      ),
    };
  }

  const dateTag = formatDateOnlyParts(parts.year, parts.month, parts.day);
  return {
    parsed: {
      isoLocal,
      label: `${dateTag} ${parsedTime.label}`,
      epochMs,
    },
  };
}

/**
 * Extracts explicit relative/absolute dates (YYYY-MM-DD) for fields like
 * `requiredByDate` and `occasionDate` using the user's current timezone.
 */
export function extractCalendarDateOnly(params: {
  message: string;
  now?: Date;
  timeZone?: string;
}): string | null {
  const now = params.now ?? new Date();
  const tz = resolveSafeTimeZone(params.timeZone);
  const nowParts = getZonedParts(now, tz);
  const parsed = parseExplicitDateFromFragment(params.message, nowParts);
  if (!parsed) return null;
  return formatDateOnlyParts(parsed.year, parsed.month, parsed.day);
}

/**
 * Deterministic timezone-aware extractor & validator for `preparedAt` and `availableUntil`.
 * - Resolves relative dates ("today", "tomorrow", "day after tomorrow") strictly from `now` in `timeZone`.
 * - Parses explicit dates (ISO, DD/MM/YYYY, DD-MM-YYYY, Month names).
 * - Separates preparation clauses from expiry/availability clauses cleanly.
 * - Enforces: preparedAt may be past/today/future; availableUntil MUST be future AND > preparedAt.
 */
export function extractDateTimeUpdates(params: {
  message: string;
  now?: Date;
  timeZone?: string;
  awaitingField?: string | null;
  existingPreparedAt?: string | null;
  existingAvailableUntil?: string | null;
  language?: 'en' | 'hi' | 'te';
}): DateTimeExtractionResult {
  const {
    message,
    now = new Date(),
    timeZone = DEFAULT_CHATBOT_TIMEZONE,
    awaitingField,
    existingPreparedAt,
    existingAvailableUntil,
    language = 'en',
  } = params;

  const tz = resolveSafeTimeZone(timeZone);
  const nowParts = getZonedParts(now, tz);
  const hasTimeContrast =
    /(?:am|pm|గంటల|बजे|:\d{2})/i.test(message) &&
    /(?:\bnot\b.*?\b(?:but|it|make)|కాదు|కాకుండా|नहीं)/i.test(message);
  const normalizedMessage = normalizeIndicHourWordsInTimeText(
    hasTimeContrast
      ? extractAffirmativeReplacementSegment(message).textForExtraction
      : message
  );
  const result: DateTimeExtractionResult = { strippedMessage: message };

  // Handle "freshly prepared" / "just cooked"
  if (
    /\b(freshly\s+prepared|just\s+prepared|freshly\s+cooked|just\s+cooked)\b/i.test(
      normalizedMessage
    ) &&
    !/\b(prepared\s+at|preparation\s+time)\b.*\d/i.test(normalizedMessage)
  ) {
    const d = new Date(now.getTime() - 15 * 60 * 1000);
    const parts = getZonedParts(d, tz);
    result.preparedAt = {
      isoLocal: formatIsoLocalParts(parts),
      label: 'Freshly prepared',
      epochMs: d.getTime(),
    };
  }

  // Locate explicit preparation-time clause
  const prepClauseMatch = normalizedMessage.match(
    /(?:(?:set|change|update|modify|make)\s+(?:the\s+)?)?(?:preparation\s+time|prep\s+time|prepared(?:\s+at)?|prepare|cooked(?:\s+at)?|made(?:\s+at)?)(?!\s+unchanged\b)[^,;]*?(?=\s*(?:\band\s+(?:make\s+it\s+|keep\s+|available|availab|until|till|expiry|valid)|available\b|availability\b|extend\s+expiry\b|expiry\b|until\b|till\b|at\s+[A-Z][\w\s]+$|[,;]|$))/i
  );

  // Locate explicit availability/expiry clause
  const availClauseMatch = normalizedMessage.match(
    /(?:(?:set|change|update|modify|extend|make(?:\s+it)?)\s+(?:the\s+)?)?(?:availability(?:\s+expiry)?|available(?:\s+(?:until|till|before|for|to))?|expiry(?:\s+time)?(?:\s+(?:until|till|to))?|valid\s+(?:until|till)|until|till)[^,;]*?(?=\s*(?:\band\s+(?:set|change|update|prep|prepared)|,\s*(?:pickup|address)|(?<!\d:\d{2}\s)\bat\s+[A-Z][\p{L}]{2,}|[,;]|$))/iu
  );

  let workingStrip = normalizedMessage;

  // SOV clause handling for Hindi / Telugu multi-clause & single-clause time statements
  // e.g. "మర్చిపోయాను ఇవాళ మార్నింగ్ ఎనిమిది గంటలకు మేము తయారు చేసాము"
  if (/[\u0900-\u097F\u0C00-\u0C7F]/.test(normalizedMessage)) {
    const clauses = normalizedMessage
      .split(/[,;।]|\s+और\s+|\s+మరియు\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const clause of clauses) {
      const isPrepSeg = /तैयार|पकाया|बनाया|తయారు|వండిన|చేసాము|చేశాము/i.test(clause);
      const isAvailSeg = /उपलब्ध|समाप्ति|तक\b|तक$|అందుబాటు|వరకు|గడువు/i.test(clause);
      if (isPrepSeg && !isAvailSeg && !result.preparedAt && !result.preparedAtError) {
        const res = resolveDateTimeFragment({
          fragment: clause,
          targetRole: 'preparedAt',
          now,
          nowParts,
          timeZone: tz,
          language,
        });
        if (res.error) result.preparedAtError = res.error;
        else if (res.parsed) {
          result.preparedAt = res.parsed;
          workingStrip = workingStrip.replace(clause, ' ');
        }
      } else if (
        isAvailSeg &&
        !isPrepSeg &&
        !result.availableUntil &&
        !result.availableUntilError
      ) {
        const res = resolveDateTimeFragment({
          fragment: clause,
          targetRole: 'availableUntil',
          now,
          nowParts,
          timeZone: tz,
          language,
        });
        if (res.error) result.availableUntilError = res.error;
        else if (res.parsed) {
          result.availableUntil = res.parsed;
          workingStrip = workingStrip.replace(clause, ' ');
        }
      }
    }
  }

  if (prepClauseMatch?.[0] && !result.preparedAt) {
    const res = resolveDateTimeFragment({
      fragment: prepClauseMatch[0],
      targetRole: 'preparedAt',
      now,
      nowParts,
      timeZone: tz,
      language,
    });
    if (res.error) {
      result.preparedAtError = res.error;
    } else if (res.parsed) {
      result.preparedAt = res.parsed;
      workingStrip = workingStrip.replace(prepClauseMatch[0], ' ');
    }
  }

  if (availClauseMatch?.[0] && !result.availableUntil) {
    const res = resolveDateTimeFragment({
      fragment: availClauseMatch[0],
      targetRole: 'availableUntil',
      now,
      nowParts,
      timeZone: tz,
      language,
    });
    if (res.error) {
      result.availableUntilError = res.error;
    } else if (res.parsed) {
      result.availableUntil = res.parsed;
      workingStrip = workingStrip.replace(availClauseMatch[0], ' ');
    }
  }

  // Bare or prefix/suffix-wrapped date/time follow-up when awaiting a single field
  // (e.g. "Yes, today at 7:00 AM it was prepared." / "అవును, ఈరోజు ఉదయం 7 గంటలకు తయారు చేశాము.")
  const stripConversationalWrapper = (raw: string): string =>
    raw
      .replace(
        /^(?:(?:yes|yeah|yep|sure|okay|ok|well|actually|i\s+forgot|no|nope)\b|हाँ|हां|अच्छा|ठीक है|मैं\s*भूल\s*गया|भूल\s*गई|असल\s*में|नहीं|सही\s*समय|అవును|సరే|మర్చిపోయాను|నిజానికి|కాదు)[,.\s;]*/iu,
        ''
      )
      .replace(
        /\b(?:the\s+correct\s+time\s+is|it\s+was|it\s+is|change\s+it\s+to)\b\s*/i,
        ''
      )
      .replace(
        /\b(?:it\s+was|the\s+food\s+was|food\s+was|was|i\s+prepared\s+it|i\s+cooked\s+it)\s*(?:prepared|cooked)\b[.?!\s]*$/i,
        ''
      )
      .replace(
        /\b(?:it\s+(?:will\s+be|is)|food\s+(?:will\s+be|is))\s*(?:available|valid|good)\b[.?!\s]*$/i,
        ''
      )
      .replace(
        /(?:को\s*)?(?:तैयार|पकाया|बनाया)\s*(?:किया\s*गया\s*(?:था|है)?|था|गया)?[।.?!\s]*$/i,
        ''
      )
      .replace(
        /(?:తయారు\s*(?:చేశాము|చేసాము|చేశాను|చేసాను|చేయబడింది)|వండాము|వండించాము)[.?!\s]*$/i,
        ''
      )
      .replace(/(?:तक\s*उपलब्ध\s*(?:है|रहेगा)?|उपलब्ध\s*(?:है|रहेगा))[।.?!\s]*$/i, '')
      .replace(/(?:వరకు\s*అందుబాటులో\s*(?:ఉంటుంది|ఉంది))[.?!\s]*$/i, '')
      .replace(/(?:कर\s*दो|మార్చు|మార్చండి)[।.?!\s]*$/iu, '')
      .trim();

  const cleanedForPending = stripConversationalWrapper(workingStrip);
  const canFallbackPrepared =
    (awaitingField === 'preparedAt' || awaitingField === '_preparedAt') &&
    !result.preparedAt &&
    !result.preparedAtError &&
    !result.availableUntilError &&
    cleanedForPending.length > 0;
  const canFallbackAvail =
    (awaitingField === 'availableUntil' || awaitingField === '_availableUntil') &&
    !result.availableUntil &&
    !result.availableUntilError &&
    !result.preparedAtError &&
    cleanedForPending.length > 0;

  if (
    canFallbackPrepared ||
    canFallbackAvail ||
    (!result.preparedAt &&
      !result.preparedAtError &&
      !result.availableUntil &&
      !result.availableUntilError &&
      !prepClauseMatch &&
      !availClauseMatch)
  ) {
    const parseInput = cleanedForPending;
    const hasTimeOrDay = Boolean(
      parseTimeFromFragment(parseInput, 'availableUntil') ||
        parseExplicitDateFromFragment(parseInput, nowParts)
    );
    if (hasTimeOrDay) {
      if (awaitingField === 'preparedAt' || awaitingField === '_preparedAt') {
        const res = resolveDateTimeFragment({
          fragment: parseInput,
          targetRole: 'preparedAt',
          now,
          nowParts,
          timeZone: tz,
          language,
        });
        if (res.error) result.preparedAtError = res.error;
        else if (res.parsed) {
          result.preparedAt = res.parsed;
          workingStrip = '';
        }
      } else if (
        awaitingField === 'availableUntil' ||
        awaitingField === '_availableUntil'
      ) {
        const res = resolveDateTimeFragment({
          fragment: parseInput,
          targetRole: 'availableUntil',
          now,
          nowParts,
          timeZone: tz,
          language,
        });
        if (res.error) result.availableUntilError = res.error;
        else if (res.parsed) {
          result.availableUntil = res.parsed;
          workingStrip = '';
        }
      } else if (
        /\b(change|set|update|make)\s+(?:the\s+)?(?:it|time|date)\s+to\b/i.test(
          message
        )
      ) {
        result.ambiguousTarget = true;
      }
    }
  }

  // Cross-validate availableUntil > preparedAt
  const effectivePrepared = result.preparedAt
    ? result.preparedAt
    : existingPreparedAt
      ? (() => {
          const p = parseIsoLocalInTimeZone(existingPreparedAt, tz);
          return p
            ? {
                isoLocal: existingPreparedAt,
                label: existingPreparedAt,
                epochMs: p.epochMs,
              }
            : null;
        })()
      : null;

  const effectiveAvail = result.availableUntil
    ? result.availableUntil
    : existingAvailableUntil && result.preparedAt
      ? (() => {
          const p = parseIsoLocalInTimeZone(existingAvailableUntil, tz);
          return p
            ? {
                isoLocal: existingAvailableUntil,
                label: existingAvailableUntil,
                epochMs: p.epochMs,
              }
            : null;
        })()
      : null;

  if (effectivePrepared && effectiveAvail && effectiveAvail.epochMs <= effectivePrepared.epochMs) {
    if (result.availableUntil) {
      result.availableUntil = undefined;
      result.availableUntilError =
        language === 'te'
          ? 'అందుబాటులో ఉండే గడువు సమయం, తయారు చేసిన సమయం కంటే తర్వాత ఉండాలి.'
          : language === 'hi'
            ? 'उपलब्धता समाप्ति का समय, तैयारी के समय के बाद का होना चाहिए।'
            : 'Available-until expiry must be later than the preparation time.';
    } else if (result.preparedAt) {
      result.preparedAt = undefined;
      result.preparedAtError =
        language === 'te'
          ? 'తయారు చేసిన సమయం, అందుబాటులో ఉండే గడువు కంటే ముందు ఉండాలి.'
          : language === 'hi'
            ? 'तैयारी का समय, उपलब्धता समाप्ति के समय से पहले होना चाहिए।'
            : 'Preparation time must be earlier than the available-until expiry time.';
    }
  }

  result.strippedMessage = workingStrip.replace(/\s+/g, ' ').trim();
  return result;
}
