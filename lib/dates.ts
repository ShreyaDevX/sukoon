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
