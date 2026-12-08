/**
 * Client upload helpers with live XHR progress %, timeouts,
 * Cloudinary direct upload, Supabase Signed Upload URL, and local /api/upload fallback.
 */

export interface UploadedTrustDocResult {
  id: string;
  name: string;
  originalName?: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface UploadedVideoResult {
  url: string;
  posterUrl?: string;
}

interface XhrUploadOptions {
  url: string;
  method?: "POST" | "PUT";
  formData: FormData;
  timeoutMs?: number;
  withCredentials?: boolean;
  includeUserToken?: boolean;
  onProgress?: (pct: number) => void;
}

function sendFormDataWithProgress<T = Record<string, unknown>>({
  url,
  method = "POST",
  formData,
  timeoutMs = 30_000,
  withCredentials = false,
  includeUserToken = true,
  onProgress,
}: XhrUploadOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.withCredentials = withCredentials;
    xhr.timeout = timeoutMs;

    if (includeUserToken && typeof window !== "undefined") {
      const userToken = localStorage.getItem("pc_user_token");
      if (userToken) {
        try {
          xhr.setRequestHeader("x-user-token", userToken);
        } catch {
          // ignore
        }
      }
    }

    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        xhr.abort();
        reject(new Error("Upload timed out. Please try again."));
      }, timeoutMs);
    };
    resetIdleTimer();

    xhr.upload.onprogress = (ev) => {
      resetIdleTimer();
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (idleTimer) clearTimeout(idleTimer);
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(data as T);
      } else {
        const errMsg =
          typeof data.error === "string"
            ? data.error
            : typeof (data.error as { message?: string } | undefined)?.message === "string"
            ? (data.error as { message: string }).message
            : typeof data.message === "string"
            ? data.message
            : "Didn't upload. Please try again.";
        reject(new Error(errMsg));
      }
    };

    xhr.onerror = () => {
      if (idleTimer) clearTimeout(idleTimer);
      reject(new Error("Didn't upload. Please try again."));
    };

    xhr.ontimeout = () => {
      if (idleTimer) clearTimeout(idleTimer);
      reject(new Error("Upload timed out. Please try again."));
    };

    xhr.send(formData);
  });
}

function getClientUserIdentity(): { token?: string; userId?: string; phone?: string } {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("pc_user_token") || undefined;
  let userId: string | undefined;
  let phone: string | undefined;
  try {
    const rawUser = localStorage.getItem("pc_user");
    if (rawUser) {
      const u = JSON.parse(rawUser);
      if (typeof u?.id === "string") userId = u.id;
      if (typeof u?.phone === "string") phone = u.phone;
    }
  } catch {
    // ignore
  }
  return { token, userId, phone };
}

type UploadSignResponse =
  | { mode: "local" }
  | {
      mode: "cloudinary";
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      resourceType: "image" | "video";
    }
  | {
      mode: "supabase";
      signedUrl: string;
      token: string;
      path: string;
      publicUrl: string;
      resourceType: "image" | "video";
    };

async function getUploadSignature(
  resourceType: "image" | "video",
  fileName?: string,
  prefer?: "cloudinary" | "supabase"
): Promise<UploadSignResponse> {
  try {
    const { token, userId, phone } = getClientUserIdentity();
    const res = await fetch("/api/upload/sign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "x-user-token": token } : {}),
      },
      credentials: "include",
      body: JSON.stringify({
        folder: "pc_nagpur_listings",
        resourceType,
        fileName,
        prefer,
        userId,
        phone,
      }),
    });
    if (!res.ok) return { mode: "local" };
    return (await res.json()) as UploadSignResponse;
  } catch {
    return { mode: "local" };
  }
}

async function uploadDirectToSupabase(
  file: File,
  signedUrl: string,
  publicUrl: string,
  timeoutMs: number,
  onProgress: (pct: number) => void
): Promise<string> {
  const fd = new FormData();
  fd.append("cacheControl", "3600");
  fd.append("", file);

  await sendFormDataWithProgress({
    url: signedUrl,
    method: "PUT",
    formData: fd,
    timeoutMs,
    withCredentials: false,
    includeUserToken: false,
    onProgress,
  });

  return publicUrl;
}

function appendLocalUserFields(fd: FormData): void {
  const { userId, phone } = getClientUserIdentity();
  if (userId) fd.append("userId", userId);
  if (phone) fd.append("phone", phone);
}

export async function uploadPropertyPhoto(
  file: File,
  onProgress: (pct: number) => void
): Promise<string> {
  let sig = await getUploadSignature("image", file.name);

  if (sig.mode === "cloudinary") {
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", sig.apiKey);
      fd.append("timestamp", String(sig.timestamp));
      fd.append("signature", sig.signature);
      fd.append("folder", sig.folder);

      const cldRes = await sendFormDataWithProgress<{ secure_url?: string; url?: string }>({
        url: `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
        formData: fd,
        timeoutMs: 25_000,
        withCredentials: false,
        includeUserToken: false,
        onProgress,
      });
      if (cldRes.secure_url || cldRes.url) {
        return cldRes.secure_url || cldRes.url || "";
      }
    } catch {
      // Try Supabase signed URL before falling back to server /api/upload
      sig = await getUploadSignature("image", file.name, "supabase");
    }
  }

  if (sig.mode === "supabase") {
    try {
      return await uploadDirectToSupabase(file, sig.signedUrl, sig.publicUrl, 30_000, onProgress);
    } catch {
      // Fall through to /api/upload
    }
  }

  const fd = new FormData();
  fd.append("file", file);
  appendLocalUserFields(fd);
  const localRes = await sendFormDataWithProgress<{ url?: string; error?: string }>({
    url: "/api/upload",
    formData: fd,
    timeoutMs: 25_000,
    withCredentials: true,
    onProgress,
  });
  if (!localRes.url) {
    throw new Error(localRes.error || "Didn't upload. Please try again.");
  }
  return localRes.url;
}

export async function uploadPropertyVideo(
  file: File,
  onProgress: (pct: number) => void
): Promise<UploadedVideoResult> {
  let sig = await getUploadSignature("video", file.name);

  if (sig.mode === "cloudinary") {
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", sig.apiKey);
      fd.append("timestamp", String(sig.timestamp));
      fd.append("signature", sig.signature);
      fd.append("folder", sig.folder);

      const cldRes = await sendFormDataWithProgress<{ secure_url?: string; url?: string }>({
        url: `https://api.cloudinary.com/v1_1/${sig.cloudName}/video/upload`,
        formData: fd,
        timeoutMs: 120_000,
        withCredentials: false,
        includeUserToken: false,
        onProgress,
      });
      const secureUrl = cldRes.secure_url || cldRes.url;
      if (secureUrl) {
        const posterUrl = secureUrl.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, ".jpg$2");
        return { url: secureUrl, posterUrl };
      }
    } catch {
      // Try Supabase direct signed upload next (supports up to 100 MB)
      sig = await getUploadSignature("video", file.name, "supabase");
    }
  }

  if (sig.mode === "supabase") {
    try {
      const url = await uploadDirectToSupabase(file, sig.signedUrl, sig.publicUrl, 120_000, onProgress);
      return { url };
    } catch (err) {
      // If file exceeds serverless 4 MB proxy cap, report the direct cloud failure cleanly
      if (file.size > 4 * 1024 * 1024) {
        throw err instanceof Error ? err : new Error("Didn't upload. Please try again.");
      }
    }
  }

  const fd = new FormData();
  fd.append("file", file);
  appendLocalUserFields(fd);
  const localRes = await sendFormDataWithProgress<{ url?: string; error?: string }>({
    url: "/api/upload?type=video",
    formData: fd,
    timeoutMs: 120_000,
    withCredentials: true,
    onProgress,
  });
  if (!localRes.url) {
    throw new Error(localRes.error || "Didn't upload. Please try again.");
  }
  return { url: localRes.url };
}

export async function uploadTrustDocument(
  file: File,
  onProgress: (pct: number) => void,
  replacesId?: string
): Promise<UploadedTrustDocResult> {
  const fd = new FormData();
  fd.append("file", file);
  if (replacesId) {
    fd.append("replaces", replacesId);
  }
  appendLocalUserFields(fd);
  const res = await sendFormDataWithProgress<{
    success?: boolean;
    document?: UploadedTrustDocResult;
    error?: string;
  }>({
    url: "/api/verification-documents",
    formData: fd,
    timeoutMs: 30_000,
    withCredentials: true,
    onProgress,
  });
  if (!res.success || !res.document?.id) {
    throw new Error(res.error || "Didn't upload. Please try again.");
  }
  return res.document;
}
