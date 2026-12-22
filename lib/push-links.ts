/**
 * Where each notification opens. Every value must be a real page under app/;
 * a hand-typed path that doesn't exist opens a 404 when the notification is
 * tapped. Keep them here, and change them together with the page folders.
 */
export const PUSH_LINKS = {
  /** The patient home. Also where a notification goes if it has no usable link. */
  home: "/patient",
  checkin: "/patient/check-in",
  appointments: "/patient/appointments",
  /** The waiting questionnaires are listed on the patient home page. */
  questionnaires: "/patient",
  settings: "/patient/settings",
} as const;
