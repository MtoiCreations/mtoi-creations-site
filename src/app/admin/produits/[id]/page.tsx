"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Loader2,
  Image as ImageIcon,
  X,
  Plus,
  Palette,
} from "lucide-react";
import { categories } from "@/data/categories";

interface Produit {
  id: string;
  nom: string;
  description: string;
  prix: number;
  categorie: string;
  sous_categorie: string | null;
  quantite_disponible: number;
  sur_commande: boolean;
  delais_fabrication: string | null;
  photos: string[];
  couleurs: string[];
  etiquettes: string[];
}

export default function EditProduitPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    nom: "",
    description: "",
    prix: "",
    categorie: "",
    sousCategorie: "",
    quantiteDisponible: "0",
    surCommande: true,
    delaisFabrication: "5 à 7 jours ouvrables",
    photos: [] as string[],
    couleurs: [] as string[],
    etiquettes: [] as string[],
  });

  const [newCouleur, setNewCouleur] = useState("");
  const [newEtiquette, setNewEtiquette] = useState("");

  useEffect(() => {
    const token = sessionStorage.getItem("adminAuth");
    if (!token) {
      router.push("/admin");
      return;
    }
    loadProduit(token);
  }, [id, router]);

  const loadProduit = async (token: string) => {
    try {
      const res = await fetch("/api/admin/produits", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const produits: Produit[] = await res.json();
        const produit = produits.find((p) => p.id === id);
        if (produit) {
          setForm({
            nom: produit.nom,
            description: produit.description || "",
            prix: produit.prix.toString(),
            categorie: produit.categorie,
            sousCategorie: produit.sous_categorie || "",
            quantiteDisponible: produit.quantite_disponible.toString(),
            surCommande: produit.sur_commande,
            delaisFabrication: produit.delais_fabrication || "",
            photos: produit.photos || [],
            couleurs: produit.couleurs || [],
            etiquettes: produit.etiquettes || [],
          });
        } else {
          setError("Produit non trouvé");
        }
      }
    } catch (err) {
      console.error("Erreur chargement:", err);
      setError("Erreur lors du chargement");
    } finally {
      setLoading(false);
    }
  };

  const selectedCategorie = categories.find((c) => c.nom === form.categorie);
  const sousCategories = selectedCategorie?.sousCategories || [];

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setError("");

    const token = sessionStorage.getItem("adminAuth");
    const newPhotos: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const formData = new FormData();
      formData.append("file", file);

      try {
        const res = await fetch("/api/admin/upload", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });

        if (res.ok) {
          const data = await res.json();
          newPhotos.push(data.url);
        }
      } catch (err) {
        console.error("Erreur upload:", err);
      }
    }

    setForm((prev) => ({ ...prev, photos: [...prev.photos, ...newPhotos] }));
    setUploading(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removePhoto = (index: number) => {
    setForm((prev) => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index),
    }));
  };

  const addCouleur = () => {
    if (newCouleur.trim() && !form.couleurs.includes(newCouleur.trim())) {
      setForm((prev) => ({
        ...prev,
        couleurs: [...prev.couleurs, newCouleur.trim()],
      }));
      setNewCouleur("");
    }
  };

  const removeCouleur = (index: number) => {
    setForm((prev) => ({
      ...prev,
      couleurs: prev.couleurs.filter((_, i) => i !== index),
    }));
  };

  const addEtiquette = () => {
    if (newEtiquette.trim() && !form.etiquettes.includes(newEtiquette.trim())) {
      setForm((prev) => ({
        ...prev,
        etiquettes: [...prev.etiquettes, newEtiquette.trim().toLowerCase()],
      }));
      setNewEtiquette("");
    }
  };

  const removeEtiquette = (index: number) => {
    setForm((prev) => ({
      ...prev,
      etiquettes: prev.etiquettes.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!form.nom || !form.prix || !form.categorie) {
      setError("Veuillez remplir les champs obligatoires");
      return;
    }

    setSaving(true);
    const token = sessionStorage.getItem("adminAuth");

    try {
      const res = await fetch("/api/admin/produits", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, ...form }),
      });

      if (res.ok) {
        router.push("/admin/produits");
      } else {
        const data = await res.json();
        setError(data.error || "Erreur lors de la sauvegarde");
      }
    } catch (err) {
      console.error("Erreur sauvegarde:", err);
      setError("Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 bg-fond flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-framboise" />
      </div>
    );
  }

  return (
    <div className="flex-1 bg-fond">
      {/* Header */}
      <header className="bg-surface border-b border-encre/10 sticky top-0 z-40">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-4">
          <Link
            href="/admin/produits"
            className="p-2 -ml-2 text-encre/70 hover:text-encre transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="font-titre text-xl text-encre flex-1">
            Modifier le produit
          </h1>
        </div>
      </header>

      {/* Form */}
      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Lien vers les variantes */}
        <Link
          href={`/admin/produits/${id}/variantes`}
          className="block bg-surface border border-encre/10 p-4 mb-6 hover:border-encre/30 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-framboise/10 rounded-full flex items-center justify-center">
              <Palette className="w-6 h-6 text-framboise" />
            </div>
            <div className="flex-1">
              <h2 className="font-titre font-medium text-encre">Gérer les variantes</h2>
              <p className="text-sm text-encre/70">Couleurs, motifs et accessoires inclus</p>
            </div>
            <ArrowLeft className="w-5 h-5 text-encre/65 rotate-180" />
          </div>
        </Link>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Photos */}
          <div className="bg-surface border border-encre/10 p-4">
            <label className="block text-sm font-medium text-encre mb-3">
              Photos
            </label>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mb-3">
              {form.photos.map((photo, index) => (
                <div
                  key={index}
                  className="relative aspect-square bg-fond rounded-[4px] overflow-hidden group"
                >
                  <img
                    src={photo}
                    alt={`Photo ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(index)}
                    className="absolute top-1 right-1 w-6 h-6 bg-erreur text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="absolute top-1 left-1 w-6 h-6 bg-encre/50 text-fond rounded-full flex items-center justify-center text-xs">
                    {index + 1}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="aspect-square border-2 border-dashed border-encre/25 rounded-[4px] flex flex-col items-center justify-center text-encre/65 hover:border-framboise hover:text-framboise transition-colors disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <>
                    <ImageIcon className="w-6 h-6 mb-1" />
                    <span className="text-xs">Ajouter</span>
                  </>
                )}
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          {/* Infos de base */}
          <div className="bg-surface border border-encre/10 p-4 space-y-4">
            <div>
              <label className="block text-sm font-medium text-encre mb-1">
                Nom du produit *
              </label>
              <input
                type="text"
                value={form.nom}
                onChange={(e) => setForm({ ...form, nom: e.target.value })}
                className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-encre mb-1">
                Description
              </label>
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                rows={5}
                className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-encre mb-1">
                  Prix ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.prix}
                  onChange={(e) => setForm({ ...form, prix: e.target.value })}
                  className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-encre mb-1">
                  Quantité en stock
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.quantiteDisponible}
                  onChange={(e) =>
                    setForm({ ...form, quantiteDisponible: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise"
                />
              </div>
            </div>
          </div>

          {/* Catégorie */}
          <div className="bg-surface border border-encre/10 p-4 space-y-4">
            <div>
              <label className="block text-sm font-medium text-encre mb-1">
                Catégorie *
              </label>
              <select
                value={form.categorie}
                onChange={(e) =>
                  setForm({ ...form, categorie: e.target.value, sousCategorie: "" })
                }
                className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise bg-surface"
              >
                <option value="">Sélectionner...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.nom}>
                    {cat.nom}
                  </option>
                ))}
              </select>
            </div>

            {sousCategories.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-encre mb-1">
                  Sous-catégorie
                </label>
                <select
                  value={form.sousCategorie}
                  onChange={(e) =>
                    setForm({ ...form, sousCategorie: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise bg-surface"
                >
                  <option value="">Sélectionner...</option>
                  {sousCategories.map((sc) => (
                    <option key={sc.id} value={sc.nom}>
                      {sc.nom}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Options */}
          <div className="bg-surface border border-encre/10 p-4 space-y-4">
            <div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.surCommande}
                  onChange={(e) =>
                    setForm({ ...form, surCommande: e.target.checked })
                  }
                  className="w-5 h-5 rounded border-encre/25 text-framboise focus:ring-framboise"
                />
                <span className="text-sm font-medium text-encre">
                  Disponible sur commande
                </span>
              </label>
            </div>

            {form.surCommande && (
              <div>
                <label className="block text-sm font-medium text-encre mb-1">
                  Délai de fabrication
                </label>
                <input
                  type="text"
                  value={form.delaisFabrication}
                  onChange={(e) =>
                    setForm({ ...form, delaisFabrication: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise"
                />
              </div>
            )}
          </div>

          {/* Couleurs */}
          <div className="bg-surface border border-encre/10 p-4">
            <label className="block text-sm font-medium text-encre mb-3">
              Couleurs disponibles
            </label>

            <div className="flex flex-wrap gap-2 mb-3">
              {form.couleurs.map((couleur, index) => (
                <span
                  key={index}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-fond rounded-[4px] text-sm"
                >
                  {couleur}
                  <button
                    type="button"
                    onClick={() => removeCouleur(index)}
                    className="text-encre/65 hover:text-erreur"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newCouleur}
                onChange={(e) => setNewCouleur(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && (e.preventDefault(), addCouleur())
                }
                placeholder="Ajouter une couleur..."
                className="flex-1 px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise text-sm"
              />
              <button
                type="button"
                onClick={addCouleur}
                className="px-3 py-2 bg-fond text-encre rounded-[4px] hover:bg-encre/10 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Étiquettes */}
          <div className="bg-surface border border-encre/10 p-4">
            <label className="block text-sm font-medium text-encre mb-3">
              Étiquettes (pour la recherche)
            </label>

            <div className="flex flex-wrap gap-2 mb-3">
              {form.etiquettes.map((etiquette, index) => (
                <span
                  key={index}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-framboise/10 text-framboise rounded-[4px] text-sm"
                >
                  {etiquette}
                  <button
                    type="button"
                    onClick={() => removeEtiquette(index)}
                    className="hover:text-erreur"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newEtiquette}
                onChange={(e) => setNewEtiquette(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && (e.preventDefault(), addEtiquette())
                }
                placeholder="Ajouter une étiquette..."
                className="flex-1 px-3 py-2 border border-encre/25 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-framboise text-sm"
              />
              <button
                type="button"
                onClick={addEtiquette}
                className="px-3 py-2 bg-fond text-encre rounded-[4px] hover:bg-encre/10 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="border border-erreur/30 bg-erreur/10 text-erreur px-4 py-3 rounded-[4px] text-sm">
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={saving}
            className="w-full bg-safran text-encre py-3 rounded-[4px] font-medium flex items-center justify-center gap-2 hover:bg-safran/90 transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Save className="w-5 h-5" />
                Enregistrer les modifications
              </>
            )}
          </button>
        </form>
      </main>
    </div>
  );
}
