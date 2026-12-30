// Whether this browser is one staff sign in with, so that a page of the
// site only asks who's there when somebody may be. It opens nothing: the
// server decides who may do what.
const MARK = "tueely-staff";

export function rememberStaff(isStaff: boolean): void {
  try {
    if (isStaff) localStorage.setItem(MARK, "1");
    else localStorage.removeItem(MARK);
  } catch {
    // No storage: they go to the admin themselves.
  }
}

export function mayBeStaff(): boolean {
  try {
    return localStorage.getItem(MARK) === "1";
  } catch {
    return false;
  }
}
