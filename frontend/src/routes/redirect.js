/** Each role's landing page: users browse and book events, admins run them. */
export function homePath(user) {
  return user.role === 'admin' ? '/admin' : '/events';
}

/** Where to go after signing in: the page the user was sent away from, or their home page. */
export function postLoginPath(location, user) {
  const from = location.state?.from;
  return from?.pathname ? `${from.pathname}${from.search ?? ''}` : homePath(user);
}
