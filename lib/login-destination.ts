// Only known app pages may be used after login. Never navigate to a raw URL parameter.
const itemPath = /^\/(?:listings\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}(?:\/edit)?|inbox\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})$/i;

export function loginDestination(next?: string | string[]) {
  if (typeof next !== "string") return "/profile";
  if (["/create", "/create?category=Wanted", "/browse", "/inbox", "/admin/reports"].includes(next) || itemPath.test(next)) return next;
  return "/profile";
}

export function loginUrl(path: string) {
  const next = loginDestination(path);
  return next === "/profile" ? "/login" : "/login?next=" + encodeURIComponent(next);
}
