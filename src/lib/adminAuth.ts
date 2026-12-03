import { createHash, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

// Vérification unique du mot de passe admin, partagée par toutes les routes admin.
// Jeton attendu : en-tête « Authorization: Bearer <ADMIN_PASSWORD> ».
//
// Refuse l'accès (false) si ADMIN_PASSWORD est absent ou vide : sans cette garde,
// une requête sans en-tête serait comparée à `undefined` et acceptée.

// Limite d'essais ratés par adresse IP, en mémoire. Sur Netlify, chaque instance
// de fonction a sa propre mémoire : c'est un frein, pas une garantie.
const FENETRE_MS = 15 * 60 * 1000;
const ECHECS_MAX = 10;
const echecsParIp = new Map<string, number[]>();

function adresseIp(request: NextRequest): string {
  return (
    request.headers.get("x-nf-client-connection-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "inconnue"
  );
}

function echecsRecents(ip: string): number[] {
  const maintenant = Date.now();
  const recents = (echecsParIp.get(ip) || []).filter((t) => maintenant - t < FENETRE_MS);
  echecsParIp.set(ip, recents);
  return recents;
}

// Comparaison en temps constant : on compare les empreintes SHA-256, qui ont
// toujours la même longueur, pour ne rien révéler du mot de passe par le temps.
function egaux(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function verifierAdmin(request: NextRequest): boolean {
  const attendu = process.env.ADMIN_PASSWORD;
  if (!attendu) return false;

  const ip = adresseIp(request);
  const echecs = echecsRecents(ip);
  if (echecs.length >= ECHECS_MAX) return false;

  const recu = request.headers.get("authorization")?.replace("Bearer ", "") ?? "";
  if (recu && egaux(recu, attendu)) return true;

  echecs.push(Date.now());
  if (echecsParIp.size > 5000) echecsParIp.clear();
  return false;
}
