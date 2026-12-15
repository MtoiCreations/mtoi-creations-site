import Image from "next/image";
import Link from "next/link";
import { categories } from "@/data/categories";

// Aplat sombre du devis (encre), texte craie (fond). Le safran ne sert ici que
// de couleur de survol et pour la ligne d'engagements : sur fond encre, son
// contraste est suffisant (il ne sert jamais de texte sur fond pâle).
const lien = "text-fond/80 transition-colors hover:text-safran";

export default function Footer() {
  return (
    <footer className="bg-encre font-corps text-fond">
      <div className="mx-auto max-w-7xl px-6 pb-10 pt-16 lg:px-16 lg:pt-24">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Logo et description */}
          <div className="md:col-span-6">
            <Link href="/" aria-label="MToi Créations, retour à l'accueil" className="inline-block">
              <Image
                src="/images/logo-clair.png"
                alt="MToi Créations"
                width={953}
                height={567}
                className="h-auto w-[200px]"
              />
            </Link>
            <p className="mt-6 max-w-md text-[17px] leading-[1.65] text-fond/80">
              Essentiels lavables fabriqués à la main à Granby.
            </p>
            <p className="mt-4 font-titre text-safran">
              Fabriqué à Granby • Lavable et réutilisable • Sur mesure possible
            </p>
          </div>

          {/* Navigation */}
          <nav aria-label="Pied de page" className="md:col-span-3">
            <h2 className="mb-4 font-titre text-2xl text-fond">Navigation</h2>
            <ul className="space-y-2">
              <li>
                <Link href="/boutique" className={lien}>
                  Boutique
                </Link>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link href={`/boutique/${cat.slug}`} className={lien}>
                    {cat.nom}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/contact" className={lien}>
                  Contact
                </Link>
              </li>
            </ul>
          </nav>

          {/* Contact */}
          <div className="md:col-span-3">
            <h2 className="mb-4 font-titre text-2xl text-fond">Contact</h2>
            <ul className="space-y-2">
              <li>
                {/* <wbr /> : l'adresse passe à la ligne avant le « @ » plutôt qu'au milieu d'un mot. */}
                <a href="mailto:mtoicreations@hotmail.com" className={lien}>
                  mtoicreations
                  <wbr />
                  @hotmail.com
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com/849299194923840"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={lien}
                >
                  Facebook
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Ligne de coupe pointillée, le repère du patron */}
        <div className="mt-16 flex flex-col gap-2 border-t border-dashed border-fond/25 pt-6 text-sm text-fond/60 md:flex-row md:justify-between">
          <p>© {new Date().getFullYear()} MToi Créations. Tous droits réservés.</p>
          <p>Fait avec amour au Québec</p>
        </div>
      </div>
    </footer>
  );
}
