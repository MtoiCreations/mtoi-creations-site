"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";
import { CLASSES_STATUT } from "@/lib/statutsCommande";
import {
  ArrowLeft,
  Package,
  Clock,
  CreditCard,
  Truck,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Mail,
  Loader2,
} from "lucide-react";

interface Commande {
  id: string;
  numeroCommande: string;
  dateCreation: string;
  client: {
    prenom?: string;
    nom: string;
    email: string;
    telephone?: string;
    adresse: {
      ligne1: string;
      ligne2?: string;
      ville: string;
      province: string;
      codePostal: string;
    };
  };
  articles: Array<{
    produit: { nom: string; prix: number };
    quantite: number;
    // Forme actuelle (identique à CartItem)
    couleurSelectionnee?: string;
    tailleSelectionnee?: string;
    varianteSelectionnee?: { nom: string };
    accessoiresSelectionnes?: Array<{ accessoire: { nom: string }; variante: { nom: string } }>;
    // Forme des anciennes commandes Stripe, créées avant l'unification des noms
    couleur?: string;
    variante?: { nom: string };
  }>;
  sousTotal: number;
  fraisLivraison: number;
  total: number;
  note?: string;
  statut: string;
  numeroSuivi?: string;
  transporteur?: string;
  paiementStripe?: boolean;
}

const statuts = [
  { value: "en_attente", label: "En attente", icon: Clock, color: CLASSES_STATUT.en_attente },
  { value: "payee", label: "Payée", icon: CreditCard, color: CLASSES_STATUT.payee },
  { value: "en_production", label: "En production", icon: Package, color: CLASSES_STATUT.en_production },
  { value: "prete", label: "Prête", icon: Package, color: CLASSES_STATUT.prete },
  { value: "expediee", label: "Expédiée", icon: Truck, color: CLASSES_STATUT.expediee },
  { value: "livree", label: "Livrée", icon: CheckCircle, color: CLASSES_STATUT.livree },
  { value: "annulee", label: "Annulée", icon: XCircle, color: CLASSES_STATUT.annulee },
];

const transporteurs = [
  "Postes Canada",
  "Purolator",
  "FedEx",
  "UPS",
  "Autre",
];

export default function CommandesAdminPage() {
  const router = useRouter();
  const [commandes, setCommandes] = useState<Commande[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("tous");

  useEffect(() => {
    const token = sessionStorage.getItem("adminAuth");
    if (!token) {
      router.push("/admin");
      return;
    }
    fetchCommandes(token);
  }, [router]);

  const fetchCommandes = async (token: string) => {
    try {
      const response = await fetch("/api/commandes", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401) {
        router.push("/admin");
        return;
      }
      const data = await response.json();
      setCommandes(data.sort((a: Commande, b: Commande) =>
        new Date(b.dateCreation).getTime() - new Date(a.dateCreation).getTime()
      ));
    } catch (error) {
      console.error("Erreur:", error);
    } finally {
      setLoading(false);
    }
  };

  const updateStatut = async (
    id: string,
    newStatut: string,
    numeroSuivi?: string,
    transporteur?: string,
    envoyerEmail: boolean = true,
    forcerPaiement: boolean = false
  ) => {
    const token = sessionStorage.getItem("adminAuth");
    if (!token) {
      router.push("/admin");
      return;
    }

    setUpdating(id);
    try {
      const response = await fetch(`/api/commandes/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          statut: newStatut,
          numeroSuivi,
          transporteur,
          envoyerEmail,
          forcerPaiement,
        }),
      });

      if (response.status === 401) {
        router.push("/admin");
        return;
      }

      if (response.ok) {
        await fetchCommandes(token);
      } else {
        const data = await response.json().catch(() => null);
        alert(data?.error || "La mise à jour a échoué.");
      }
    } catch (error) {
      console.error("Erreur:", error);
    } finally {
      setUpdating(null);
    }
  };

  const getStatutInfo = (statut: string) => {
    return statuts.find((s) => s.value === statut) || statuts[0];
  };

  const filteredCommandes = filter === "tous"
    ? commandes
    : commandes.filter((c) => c.statut === filter);

  const countByStatut = (statut: string) =>
    commandes.filter((c) => c.statut === statut).length;

  if (loading) {
    return (
      <div className="flex-1 bg-fond flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-framboise" />
      </div>
    );
  }

  return (
    <div className="flex-1 bg-fond">
      <div className="container-custom py-8">
        <Link
          href="/admin"
          className="inline-flex items-center text-encre/70 hover:text-framboise transition-colors mb-6"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour à l&apos;admin
        </Link>

        <h1 className="font-titre heading-2 text-encre mb-8">Gestion des commandes</h1>

        {/* Filtres rapides */}
        <div className="flex flex-wrap gap-2 mb-6">
          <button
            onClick={() => setFilter("tous")}
            className={`px-4 py-2 rounded-[4px] text-sm font-medium transition-colors ${
              filter === "tous"
                ? "bg-framboise text-fond"
                : "bg-surface text-encre/70 hover:bg-fond"
            }`}
          >
            Toutes ({commandes.length})
          </button>
          {statuts.slice(0, -1).map((s) => (
            <button
              key={s.value}
              onClick={() => setFilter(s.value)}
              className={`px-4 py-2 rounded-[4px] text-sm font-medium transition-colors ${
                filter === s.value
                  ? "bg-framboise text-fond"
                  : "bg-surface text-encre/70 hover:bg-fond"
              }`}
            >
              {s.label} ({countByStatut(s.value)})
            </button>
          ))}
        </div>

        {/* Liste des commandes */}
        <div className="space-y-4">
          {filteredCommandes.length === 0 ? (
            <div className="bg-surface p-8 text-center">
              <Package className="h-12 w-12 text-encre/65 mx-auto mb-4" />
              <p className="text-encre/70">Aucune commande trouvée</p>
            </div>
          ) : (
            filteredCommandes.map((commande) => {
              const statutInfo = getStatutInfo(commande.statut);
              const isExpanded = expandedId === commande.id;
              const StatutIcon = statutInfo.icon;

              return (
                <div
                  key={commande.id}
                  className="bg-surface border border-encre/10 overflow-hidden"
                >
                  {/* En-tête de commande */}
                  <div
                    className="p-4 cursor-pointer hover:bg-fond/50 transition-colors"
                    onClick={() => setExpandedId(isExpanded ? null : commande.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className={`p-2 rounded-[4px] ${statutInfo.color}`}>
                          <StatutIcon className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-mono font-bold text-encre">
                            {commande.numeroCommande}
                          </p>
                          <p className="text-sm text-encre/70">
                            {commande.client.prenom} {commande.client.nom} •{" "}
                            {new Date(commande.dateCreation).toLocaleDateString("fr-CA")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-titre text-lg text-framboise font-semibold">
                          {formatPrice(commande.total)}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-5 w-5 text-encre/70" />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-encre/70" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Détails (expandable) */}
                  {isExpanded && (
                    <div className="border-t border-encre/10 p-4 space-y-6">
                      {/* Infos client */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <h3 className="font-titre font-medium text-encre mb-2">Client</h3>
                          <p className="text-sm text-encre/70">
                            {commande.client.prenom} {commande.client.nom}
                            <br />
                            {commande.client.email}
                            {commande.client.telephone && (
                              <>
                                <br />
                                {commande.client.telephone}
                              </>
                            )}
                          </p>
                        </div>
                        <div>
                          <h3 className="font-titre font-medium text-encre mb-2">Livraison</h3>
                          <p className="text-sm text-encre/70">
                            {commande.client.adresse.ligne1}
                            {commande.client.adresse.ligne2 && (
                              <>
                                <br />
                                {commande.client.adresse.ligne2}
                              </>
                            )}
                            <br />
                            {commande.client.adresse.ville},{" "}
                            {commande.client.adresse.province}{" "}
                            {commande.client.adresse.codePostal}
                          </p>
                        </div>
                      </div>

                      {/* Articles */}
                      <div>
                        <h3 className="font-titre font-medium text-encre mb-2">Articles</h3>
                        <div className="bg-fond rounded-[4px] p-3 space-y-2">
                          {commande.articles.map((item, idx) => (
                            <div
                              key={idx}
                              className="flex justify-between text-sm"
                            >
                              <span>
                                {item.produit.nom} × {item.quantite}
                                {(() => {
                                  const choix = [
                                    item.varianteSelectionnee?.nom || item.variante?.nom || item.couleurSelectionnee || item.couleur,
                                    item.tailleSelectionnee,
                                    ...(item.accessoiresSelectionnes || []).map((a) => `${a.accessoire.nom} : ${a.variante.nom}`),
                                  ].filter(Boolean);
                                  return choix.length > 0 ? (
                                    <span className="text-encre/65 ml-2">({choix.join(", ")})</span>
                                  ) : null;
                                })()}
                              </span>
                              <span className="font-medium">
                                {formatPrice(item.produit.prix * item.quantite)}
                              </span>
                            </div>
                          ))}
                          <div className="border-t border-encre/10 pt-2 flex justify-between font-medium">
                            <span>Total</span>
                            <span className="text-framboise">
                              {formatPrice(commande.total)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Note */}
                      {commande.note && (
                        <div>
                          <h3 className="font-titre font-medium text-encre mb-2">Note du client</h3>
                          <p className="border-l-4 border-safran bg-surface p-4 text-sm text-encre/80">
                            {commande.note}
                          </p>
                        </div>
                      )}

                      {/* Gestion du statut */}
                      <div className="border-t border-encre/10 pt-4">
                        <h3 className="font-titre font-medium text-encre mb-3">
                          Mettre à jour le statut
                        </h3>
                        <CommandeStatutForm
                          commande={commande}
                          updating={updating === commande.id}
                          onUpdate={updateStatut}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function CommandeStatutForm({
  commande,
  updating,
  onUpdate,
}: {
  commande: Commande;
  updating: boolean;
  onUpdate: (
    id: string,
    statut: string,
    numeroSuivi?: string,
    transporteur?: string,
    envoyerEmail?: boolean,
    forcerPaiement?: boolean
  ) => void;
}) {
  const [newStatut, setNewStatut] = useState(commande.statut);
  const [numeroSuivi, setNumeroSuivi] = useState(commande.numeroSuivi || "");
  const [transporteur, setTransporteur] = useState(commande.transporteur || "");
  const [envoyerEmail, setEnvoyerEmail] = useState(true);

  const showExpeditionFields = newStatut === "expediee";
  const hasChanges =
    newStatut !== commande.statut ||
    numeroSuivi !== (commande.numeroSuivi || "") ||
    transporteur !== (commande.transporteur || "");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {statuts.map((s) => (
          <button
            key={s.value}
            onClick={() => setNewStatut(s.value)}
            disabled={updating}
            className={`px-3 py-2 rounded-[4px] text-sm font-medium transition-colors flex items-center gap-2 ${
              newStatut === s.value
                ? s.color + " ring-2 ring-offset-2 ring-current"
                : "bg-fond text-encre/70 hover:bg-encre/10"
            }`}
          >
            <s.icon className="h-4 w-4" />
            {s.label}
          </button>
        ))}
      </div>

      {showExpeditionFields && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-fond rounded-[4px]">
          <div>
            <label className="block text-sm font-medium text-encre mb-1">
              Transporteur
            </label>
            <select
              value={transporteur}
              onChange={(e) => setTransporteur(e.target.value)}
              className="w-full px-3 py-2 border border-encre/25 rounded-[4px] bg-surface"
            >
              <option value="">Sélectionner...</option>
              {transporteurs.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-encre mb-1">
              Numéro de suivi
            </label>
            <input
              type="text"
              value={numeroSuivi}
              onChange={(e) => setNumeroSuivi(e.target.value)}
              placeholder="Ex: 1234567890"
              className="w-full px-3 py-2 border border-encre/25 rounded-[4px]"
            />
          </div>
        </div>
      )}

      {hasChanges && (
        <div className="flex items-center justify-between p-4 bg-framboise/5 rounded-[4px]">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={envoyerEmail}
              onChange={(e) => setEnvoyerEmail(e.target.checked)}
              className="rounded border-encre/25"
            />
            <Mail className="h-4 w-4 text-encre/70" />
            Envoyer un email au client
          </label>

          <button
            onClick={() => {
              // Commande par carte encore en attente : le paiement n'est pas confirmé par Stripe.
              const paiementNonConfirme =
                newStatut === "payee" &&
                commande.statut === "en_attente" &&
                !!commande.paiementStripe;
              if (
                paiementNonConfirme &&
                !window.confirm(
                  "Stripe n'a pas confirmé le paiement de cette commande. Vérifie dans Stripe que l'argent a bien été reçu.\n\nMarquer quand même la commande comme payée ?"
                )
              ) {
                return;
              }
              onUpdate(commande.id, newStatut, numeroSuivi, transporteur, envoyerEmail, paiementNonConfirme);
            }}
            disabled={updating}
            className="px-4 py-2 bg-safran text-encre rounded-[4px] font-medium hover:bg-safran/90 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {updating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Mise à jour...
              </>
            ) : (
              "Enregistrer"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
