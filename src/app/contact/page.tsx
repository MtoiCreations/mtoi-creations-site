"use client";

import { useState } from "react";
import Button from "@/components/Button";
import { Loader2 } from "lucide-react";

// Champs : fond surface, bordure encre à 25 %, état actif framboise (comme la
// page commande). Le fond bleuté de l'autoremplissage est neutralisé.
const champ =
  "w-full rounded-[4px] border bg-surface px-4 py-3 text-encre placeholder:text-encre/50 focus:border-framboise focus:outline-none focus:ring-1 focus:ring-framboise [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_theme(colors.surface)] [&:-webkit-autofill]:[-webkit-text-fill-color:theme(colors.encre)]";
const bordureChamp = (erreur?: string) => (erreur ? "border-erreur" : "border-encre/25");
const etiquette = "mb-2 block font-titre text-sm text-encre";
const lien = "text-framboise underline-offset-4 transition-colors hover:underline";

export default function ContactPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState({
    nom: "",
    email: "",
    sujet: "",
    message: "",
    // Champ piège invisible : un humain le laisse vide, un robot le remplit.
    siteWeb: "",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.nom.trim()) newErrors.nom = "Ton nom est requis.";
    if (!formData.email.trim()) {
      newErrors.email = "Ton courriel est requis.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Ce courriel n'est pas valide.";
    }
    if (!formData.sujet.trim()) newErrors.sujet = "Choisis un sujet.";
    if (!formData.message.trim()) newErrors.message = "Écris ton message.";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (response.status === 429) {
        alert("Trop de messages envoyés. Réessaie dans quelques minutes.");
        return;
      }
      if (!response.ok) {
        throw new Error("Erreur lors de l'envoi du message");
      }

      setIsSuccess(true);
      setFormData({ nom: "", email: "", sujet: "", message: "", siteWeb: "" });
    } catch (error) {
      console.error("Erreur:", error);
      alert("Une erreur est survenue. Réessaie dans un instant.");
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="min-h-[60vh] bg-fond py-14 font-corps md:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-16">
          <div role="status" className="max-w-[65ch]">
            <h1 className="mb-4 font-titre text-[36px] font-semibold leading-[1.05] text-encre md:text-[56px]">
              Message envoyé
            </h1>
            <p className="mb-10 text-[17px] leading-[1.65] text-encre/80">
              Merci de m&apos;avoir écrit. Je te réponds généralement dans un délai de 24 à 48 heures.
            </p>
            <Button onClick={() => setIsSuccess(false)} variant="outline">
              Envoyer un autre message
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-fond py-14 font-corps md:py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-16">
        {/* En-tête */}
        <div className="mb-10 max-w-[65ch] md:mb-16">
          <h1 className="mb-4 font-titre text-[36px] font-semibold leading-[1.05] text-encre md:text-[56px]">
            Me contacter
          </h1>
          <p className="text-[17px] leading-[1.65] text-encre/80">
            Une question, une demande de personnalisation ou simplement envie de jaser? Écris-moi.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-x-16">
          {/* Formulaire */}
          <div className="lg:col-span-7">
            <div className="border border-encre/10 bg-surface p-6">
              <form onSubmit={handleSubmit} noValidate className="space-y-6">
                <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                  <label>
                    Site web
                    <input
                      type="text"
                      name="siteWeb"
                      tabIndex={-1}
                      autoComplete="off"
                      value={formData.siteWeb}
                      onChange={handleChange}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="contact-nom" className={etiquette}>
                      Nom *
                    </label>
                    <input
                      id="contact-nom"
                      type="text"
                      name="nom"
                      autoComplete="name"
                      value={formData.nom}
                      onChange={handleChange}
                      aria-invalid={!!errors.nom}
                      aria-describedby={errors.nom ? "contact-nom-erreur" : undefined}
                      className={`${champ} ${bordureChamp(errors.nom)}`}
                    />
                    {errors.nom && (
                      <p id="contact-nom-erreur" className="mt-2 text-sm text-erreur">
                        {errors.nom}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contact-email" className={etiquette}>
                      Courriel *
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      name="email"
                      autoComplete="email"
                      value={formData.email}
                      onChange={handleChange}
                      aria-invalid={!!errors.email}
                      aria-describedby={errors.email ? "contact-email-erreur" : undefined}
                      className={`${champ} ${bordureChamp(errors.email)}`}
                    />
                    {errors.email && (
                      <p id="contact-email-erreur" className="mt-2 text-sm text-erreur">
                        {errors.email}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-sujet" className={etiquette}>
                    Sujet *
                  </label>
                  <select
                    id="contact-sujet"
                    name="sujet"
                    value={formData.sujet}
                    onChange={handleChange}
                    aria-invalid={!!errors.sujet}
                    aria-describedby={errors.sujet ? "contact-sujet-erreur" : undefined}
                    className={`${champ} ${bordureChamp(errors.sujet)}`}
                  >
                    <option value="">Choisis un sujet</option>
                    <option value="question">Question sur un produit</option>
                    <option value="personnalisation">Demande de personnalisation</option>
                    <option value="commande">Question sur ma commande</option>
                    <option value="collaboration">Proposition de collaboration</option>
                    <option value="autre">Autre</option>
                  </select>
                  {errors.sujet && (
                    <p id="contact-sujet-erreur" className="mt-2 text-sm text-erreur">
                      {errors.sujet}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="contact-message" className={etiquette}>
                    Message *
                  </label>
                  <textarea
                    id="contact-message"
                    name="message"
                    value={formData.message}
                    onChange={handleChange}
                    rows={6}
                    aria-invalid={!!errors.message}
                    aria-describedby={errors.message ? "contact-message-erreur" : undefined}
                    className={`${champ} ${bordureChamp(errors.message)} resize-none`}
                  />
                  {errors.message && (
                    <p id="contact-message-erreur" className="mt-2 text-sm text-erreur">
                      {errors.message}
                    </p>
                  )}
                </div>

                <Button type="submit" fullWidth size="lg" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Envoi en cours...
                    </>
                  ) : (
                    "Envoyer le message"
                  )}
                </Button>
              </form>
            </div>
          </div>

          {/* Autres moyens de contact, en annotation de marge */}
          <aside className="lg:col-span-4 lg:col-start-9 lg:pt-6">
            <h2 className="mb-6 font-titre text-2xl leading-[1.3] text-encre">Autres moyens de me joindre</h2>
            <dl className="space-y-6 text-[17px] leading-[1.65]">
              <div>
                <dt className="font-titre text-sm text-encre/70">Courriel</dt>
                <dd>
                  <a href="mailto:mtoicreations@hotmail.com" className={lien}>
                    mtoicreations
                    <wbr />
                    @hotmail.com
                  </a>
                </dd>
              </div>
              <div>
                <dt className="font-titre text-sm text-encre/70">Facebook</dt>
                <dd>
                  <a href="https://www.facebook.com/849299194923840" target="_blank" rel="noopener noreferrer" className={lien}>
                    @mtoicreations
                  </a>
                  <p className="mt-1 text-sm leading-[1.5] text-encre/70">Pour voir les photos détaillées des produits.</p>
                </dd>
              </div>
            </dl>
            <p className="mt-6 border-t border-dashed border-encre/25 pt-6 text-sm leading-[1.5] text-encre/70">
              Je réponds généralement dans un délai de 24 à 48 heures.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
