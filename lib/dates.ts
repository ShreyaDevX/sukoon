// Check-ins are one per calendar day. The app serves patients in India, so a
// "day" follows India time rather than the server's (UTC on Vercel).
export const APP_TIME_ZONE = "Asia/Kolkata";

/** Today's date as YYYY-MM-DD in the app time zone. */
export function todayInAppTz() {
  return new Date().toLocaleDateString("en-CA", { timeZone: APP_TIME_ZONE });
}

/** Shift a YYYY-MM-DD date by a number of days. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The calendar day (YYYY-MM-DD) of a timestamp, in the app time zone. */
export function dayInAppTz(timestamp: string) {
  return new Date(timestamp).toLocaleDateString("en-CA", {
    timeZone: APP_TIME_ZONE,
  });
}

/** A timestamp for people to read, e.g. "12 Dec 2026". */
export function formatDay(timestamp: string) {
  return new Date(timestamp).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: APP_TIME_ZONE,
  });
}

/** The instant a YYYY-MM-DD day begins in India (UTC+05:30, no DST). */
export function startOfDay(date: string) {
  return `${date}T00:00:00+05:30`;
}

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

/** "Thu 17 Dec" for a timestamp or a YYYY-MM-DD date, in India time. */
export function formatWeekday(value: string) {
  const at = dateOnly.test(value) ? startOfDay(value) : value;
  return new Date(at).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: APP_TIME_ZONE,
  });
}

/** "11:00 am" for a timestamp, in India time. */
export function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: APP_TIME_ZONE,
  });
}

/** "Thu 17 Dec, 11:00 am" for a timestamp, in India time. */
export function formatDateTime(timestamp: string) {
  return `${formatWeekday(timestamp)}, ${formatTime(timestamp)}`;
}

/** "10:00 am" for a database time such as "10:00:00" (already India time). */
export function formatClock(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** Whether a timestamp is now or already past. */
export function hasStarted(timestamp: string) {
  return Date.parse(timestamp) <= Date.now();
}

/** The current moment as an ISO timestamp, for "from now on" queries. */
export function nowIso() {
  return new Date().toISOString();
}
