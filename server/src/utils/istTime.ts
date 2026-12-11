export const IST_OFFSET_MINUTES = 330; // +05:30 Asia/Kolkata
export const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60 * 1000;
export const IST_TIMEZONE = 'Asia/Kolkata';

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Returns YYYY-MM-DD in Asia/Kolkata for a given UTC Date.
 */
export function getIstDateString(date: Date = new Date()): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a deadline given an ISO timestamp OR an IST date (`YYYY-MM-DD`) + optional 24h time (`HH:mm`).
 * Returns a UTC Date representing the exact deadline instant.
 */
export function parseIstDeadline(
  dateInput: string,
  timeInput?: string
): Date | null {
  const trimmedDate = dateInput.trim();
  if (!trimmedDate) {
    return null;
  }

  if (ISO_DATE_ONLY_REGEX.test(trimmedDate)) {
    const [yStr, mStr, dStr] = trimmedDate.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);

    let hours = 23;
    let minutes = 59;
    let seconds = 59;
    let ms = 999;

    if (timeInput !== undefined && timeInput.trim() !== '') {
      const timeMatch = TIME_24H_REGEX.exec(timeInput.trim());
      if (!timeMatch) {
        return null;
      }
      hours = Number(timeMatch[1]);
      minutes = Number(timeMatch[2]);
      seconds = 0;
      ms = 0;
    }

    const istAsUtcMs = Date.UTC(year, month - 1, day, hours, minutes, seconds, ms);
    const utcDate = new Date(istAsUtcMs - IST_OFFSET_MS);

    // Validate calendar rollover (e.g., 2026-02-31)
    const verifyIst = new Date(utcDate.getTime() + IST_OFFSET_MS);
    if (
      verifyIst.getUTCFullYear() !== year ||
      verifyIst.getUTCMonth() + 1 !== month ||
      verifyIst.getUTCDate() !== day
    ) {
      return null;
    }
    return utcDate;
  }

  // Full timestamp (ISO-8601 with offset or Z)
  const parsed = new Date(trimmedDate);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  // Reject naive local timestamps without explicit Z or +/-HH:MM offset unless time is zeroed
  const hasExplicitTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmedDate);
  if (!hasExplicitTimezone && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmedDate)) {
    return new Date(`${trimmedDate}+05:30`);
  }

  return parsed;
}

export function formatIstDeadlineLabel(date: Date | string): string {
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return `${parsed.toLocaleString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })} IST`;
}
