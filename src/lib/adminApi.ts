// Appel d'une route /api/admin/* depuis une page admin (navigateur seulement).
// Joint le mot de passe de la session, et ramène l'usager à l'écran de
// connexion quand il est absent ou refusé.

export type ReponseAdmin<T> =
  | { ok: true; data: T }
  | { ok: false; erreur: string; code?: string; nonAutorise?: boolean };

export async function appelAdmin<T>(url: string, init: RequestInit = {}): Promise<ReponseAdmin<T>> {
  const token = typeof window !== "undefined" ? sessionStorage.getItem("adminAuth") : null;
  if (!token) return { ok: false, erreur: "Session expirée", nonAutorise: true };

  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) return { ok: false, erreur: "Session expirée", nonAutorise: true };
    if (!res.ok) return { ok: false, erreur: data.error || "La requête a échoué.", code: data.code };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, erreur: "La requête a échoué. Vérifiez votre connexion." };
  }
}
