// Téléversement d'une photo depuis une page admin (navigateur seulement).
//
// Une photo de téléphone pèse souvent 4 à 12 Mo, alors qu'une fonction Netlify
// refuse un corps de requête de plus de 6 Mo. On la réduit donc dans le
// navigateur (1600 px au plus, JPEG) avant l'envoi : c'est largement assez
// pour reconnaître un tissu, et l'envoi est plus rapide sur réseau cellulaire.

const COTE_MAX = 1600;

async function reduire(fichier: File): Promise<Blob> {
  if (!fichier.type.startsWith("image/") || fichier.type === "image/gif") return fichier;

  try {
    const bitmap = await createImageBitmap(fichier);
    const echelle = Math.min(1, COTE_MAX / Math.max(bitmap.width, bitmap.height));
    const largeur = Math.round(bitmap.width * echelle);
    const hauteur = Math.round(bitmap.height * echelle);

    const canvas = document.createElement("canvas");
    canvas.width = largeur;
    canvas.height = hauteur;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fichier;
    ctx.drawImage(bitmap, 0, 0, largeur, hauteur);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < fichier.size ? blob : fichier;
  } catch {
    // Format que le navigateur ne sait pas décoder : on envoie l'original.
    return fichier;
  }
}

export async function televerserPhoto(
  fichier: File,
  dossier: "produits" | "materiaux" | "patrons"
): Promise<{ url: string } | { erreur: string }> {
  const token = sessionStorage.getItem("adminAuth");
  const image = await reduire(fichier);

  const formData = new FormData();
  const nom = image === fichier ? fichier.name : fichier.name.replace(/\.\w+$/, "") + ".jpg";
  formData.append("file", image, nom);
  formData.append("dossier", dossier);

  try {
    const res = await fetch("/api/admin/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) return { url: data.url };
    return { erreur: data.error || "Le téléversement de la photo a échoué." };
  } catch {
    return { erreur: "Le téléversement de la photo a échoué. Vérifiez votre connexion." };
  }
}
