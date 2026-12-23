export const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getDateParts(date: Date, timeZone: string): DateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

export function formatOwnerDateLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAYS_SHORT[weekday]}, ${day} ${MONTHS_SHORT[month - 1]}`;
}

export function formatFullDateLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const fullWeekdays = [
    'воскресенье',
    'понедельник',
    'вторник',
    'среда',
    'четверг',
    'пятница',
    'суббота',
  ];
  return `${fullWeekdays[weekday]}, ${day} ${MONTHS_SHORT[month - 1]} ${year}`;
}

export function resolveGuestTimezone(ownerTimezone: string): string {
  try {
    const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (browserTimezone) {
      new Intl.DateTimeFormat('en-US', { timeZone: browserTimezone });
      return browserTimezone;
    }
  } catch {
    // fall through to owner timezone
  }
  return ownerTimezone;
}

export function formatTimeInTimeZone(isoMoment: string, timeZone: string): string {
  const parts = getDateParts(new Date(isoMoment), timeZone);
  const hour = String(parts.hour).padStart(2, '0');
  const minute = String(parts.minute).padStart(2, '0');
  return `${hour}:${minute}`;
}

export function formatDateInTimeZone(isoMoment: string, timeZone: string): string {
  const parts = getDateParts(new Date(isoMoment), timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(
    parts.day,
  ).padStart(2, '0')}`;
}

export function formatUtcOffset(timeZone: string, date: Date): string {
  const parts = getDateParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const offsetMinutes = Math.round((asUtc - date.getTime()) / 60000);
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absolute = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
  const minutes = String(absolute % 60).padStart(2, '0');
  return `UTC${sign}${hours}:${minutes}`;
}

export function formatMomentInTimeZone(
  isoMoment: string,
  timeZone: string,
): string {
  const date = formatDateInTimeZone(isoMoment, timeZone);
  const time = formatTimeInTimeZone(isoMoment, timeZone);
  return `${formatFullDateLabel(date)}, ${time}`;
}

export function formatSlotButtonLabel(
  startAt: string,
  guestTimezone: string,
  ownerDate: string,
): string {
  const time = formatTimeInTimeZone(startAt, guestTimezone);
  const localDate = formatDateInTimeZone(startAt, guestTimezone);
  if (localDate === ownerDate) {
    return time;
  }
  const [, month, day] = localDate.split('-').map(Number);
  return `${day} ${MONTHS_SHORT[month - 1]}, ${time}`;
}
