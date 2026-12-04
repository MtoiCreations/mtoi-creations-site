import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { verifierAdmin } from "@/lib/adminAuth";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const DOSSIERS_PERMIS = ["produits", "materiaux", "patrons"];

export async function POST(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "Aucun fichier" }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const base64 = buffer.toString("base64");
    const dataUri = `data:${file.type};base64,${base64}`;

    // Dossier Cloudinary : liste fermée, pour que le formulaire ne puisse pas
    // écrire n'importe où dans le compte. Par défaut, les photos de produits.
    const dossierDemande = formData.get("dossier");
    const dossier = DOSSIERS_PERMIS.includes(dossierDemande as string)
      ? (dossierDemande as string)
      : "produits";

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: `mtoi-creations/${dossier}`,
      transformation: [
        { width: 1200, height: 1200, crop: "limit" },
        { quality: "auto:good" },
        { fetch_format: "auto" },
      ],
    });

    return NextResponse.json({
      url: result.secure_url,
      publicId: result.public_id,
    });
  } catch (error) {
    console.error("Erreur upload:", error);
    return NextResponse.json({ error: "Erreur lors du téléversement" }, { status: 500 });
  }
}
