/** Where to go after signing in: the page the user was sent away from, or the events list. */
export function postLoginPath(location) {
  const from = location.state?.from;
  return from?.pathname ? `${from.pathname}${from.search ?? ''}` : '/events';
}
