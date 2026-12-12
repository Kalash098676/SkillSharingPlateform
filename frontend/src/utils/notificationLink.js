/**
 * Notification links are written for members ("/sessions", "/matches/:id", "/meeting/:roomId"…).
 * Member pages sit behind <UserRoute>, which sends admins back to /admin, so for admins each link is
 * mapped to the matching admin page, or dropped when there is no admin equivalent (chat, profile…).
 */
const ADMIN_EQUIVALENTS = [
  [/^\/admin(\/|$)/, (link) => link],
  [/^\/(explore|skills\/|users\/)/, (link) => link], // shared pages, open to everyone
  [/^\/matches(\/|\?|$)/, () => '/admin/matches'],
  [/^\/sessions(\/|\?|$)/, () => '/admin/sessions'],
  [/^\/meeting\//, () => '/admin/meetings'],
  [/^\/exchanges(\/|\?|$)/, () => '/admin/exchanges'],
  [/^\/reports(\/|\?|$)/, () => '/admin/reports'],
  [/^\/reviews(\/|\?|$)/, () => '/admin/reviews'],
];

/** The route to open for a notification, or null when there is nothing to open for this user. */
export function notificationTarget(link, isAdmin) {
  if (!link) return null;
  if (!isAdmin) return link;
  const match = ADMIN_EQUIVALENTS.find(([pattern]) => pattern.test(link));
  return match ? match[1](link) : null;
}

export const notificationsPath = (isAdmin) => (isAdmin ? '/admin/notifications' : '/notifications');
