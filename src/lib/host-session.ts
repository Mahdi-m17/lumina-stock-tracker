const HOST_SID_KEY = "lumina-host-sid-v1";

let memory = "";

function storeSid(store: Storage, sid: string) {
  if (sid) store.setItem(HOST_SID_KEY, sid);
  else store.removeItem(HOST_SID_KEY);
}

export function readHostSid(): string {
  if (typeof window === "undefined") return "";
  try {
    return (
      localStorage.getItem(HOST_SID_KEY) ??
      sessionStorage.getItem(HOST_SID_KEY) ??
      ""
    );
  } catch {
    return "";
  }
}

export function currentHostSid() {
  return memory || readHostSid();
}

export function writeHostSid(sid: string, persist = true) {
  memory = sid;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(HOST_SID_KEY);
    localStorage.removeItem(HOST_SID_KEY);
    if (!sid) return;
    if (persist) storeSid(localStorage, sid);
    else storeSid(sessionStorage, sid);
  } catch {
    if (sid) localStorage.setItem(HOST_SID_KEY, sid);
  }
}

export function rememberHostSid(sid: string | undefined | null, persist = true) {
  const value = (sid ?? "").trim();
  if (!value.includes(".")) return false;
  writeHostSid(value, persist);
  return true;
}

export function clearHostSid() {
  memory = "";
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(HOST_SID_KEY);
    sessionStorage.removeItem(HOST_SID_KEY);
  } catch {
    /* ignore */
  }
}

export function hostAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const sid = currentHostSid();
  return sid ? { ...extra, Authorization: `Bearer ${sid}` } : { ...extra };
}
