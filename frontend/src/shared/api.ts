/** Backend bilan ishlash uchun yupqa fetch qobig'i. Xato bo'lsa `ApiError` tashlaydi. */

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

interface RequestExtra {
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

interface ClientOptions {
  getToken: () => string | null;
  /** 401 bo'lganda tokenni yangilashga urinadi; muvaffaqiyatli bo'lsa so'rov qaytariladi. */
  refresh?: () => Promise<boolean>;
  onUnauthorized?: () => void;
}

export function createClient({ getToken, refresh, onUnauthorized }: ClientOptions) {
  async function send(method: string, path: string, body?: unknown, init?: RequestExtra): Promise<Response> {
    const headers: Record<string, string> = { ...init?.headers };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
    return fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal: init?.signal,
    });
  }

  async function request<T>(method: string, path: string, body?: unknown, init?: RequestExtra): Promise<T> {
    let res = await send(method, path, body, init);
    if (res.status === 401 && refresh && (await refresh())) {
      res = await send(method, path, body, init);
    }
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401) onUnauthorized?.();
      const detail = data?.detail;
      const code = typeof detail === "string" ? detail : (detail?.code ?? `http_${res.status}`);
      throw new ApiError(res.status, code, typeof detail === "object" ? detail?.detail : undefined);
    }
    // 200 bilan JSON bo'lmagan javob (masalan, Wi-Fi kirish sahifasi) — muvaffaqiyat emas
    if (data === null) throw new ApiError(502, "bad_response");
    return data as T;
  }

  return {
    get: <T>(path: string) => request<T>("GET", path),
    post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
    patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
    put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
    delete: <T>(path: string) => request<T>("DELETE", path),
    /** multipart/form-data — fayl yuklash */
    upload: <T>(path: string, form: FormData) => request<T>("POST", path, form),
    raw: (path: string) => send("GET", path),
    /** Qo'shimcha sarlavha va bekor qilish signali bilan (offline navbat) */
    send: <T>(method: "POST" | "PATCH", path: string, body: unknown, init: RequestExtra) =>
      request<T>(method, path, body, init),
  };
}

export type ApiClient = ReturnType<typeof createClient>;
