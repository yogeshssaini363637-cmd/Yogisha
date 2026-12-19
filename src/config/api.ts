const rawBase = (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? "";

export const API_BASE_URL = rawBase.trim().replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export function liveWsUrl(): string {
  if (API_BASE_URL) {
    try {
      const parsed = new URL(API_BASE_URL);
      const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProtocol}//${parsed.host}/live`;
    } catch {
      // Fallback to current origin if VITE_BACKEND_URL is malformed
    }
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/live`;
}
