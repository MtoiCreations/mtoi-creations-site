"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogOut, Store } from "lucide-react";
import { ADMIN_AUTH_EVENT, ADMIN_AUTH_KEY } from "@/lib/adminSession";

const sections = [
  { href: "/admin", label: "Tableau de bord", exact: true },
  { href: "/admin/commandes", label: "Commandes", exact: false },
  { href: "/admin/carnet", label: "Carnet", exact: false },
  { href: "/admin/produits", label: "Produits", exact: false },
  { href: "/admin/materiel", label: "Matériel", exact: false },
  { href: "/admin/patrons", label: "Patrons", exact: false },
  { href: "/admin/calculateur", label: "Prix", exact: false },
];

// Gabarit des pages admin : navigation entre les sections et déconnexion, sans
// l'en-tête ni le pied de page publics. La barre n'apparaît qu'une fois connecté
// (l'écran de connexion de /admin reste seul).
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [connecte, setConnecte] = useState(false);
  const rangeeSections = useRef<HTMLDivElement>(null);

  // Sur téléphone, la rangée des sections défile : on y amène la section active.
  useEffect(() => {
    const active = rangeeSections.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (active && rangeeSections.current) {
      const rangee = rangeeSections.current;
      const r = rangee.getBoundingClientRect();
      const a = active.getBoundingClientRect();
      rangee.scrollLeft += a.left - r.left - (r.width - a.width) / 2;
    }
  }, [pathname, connecte]);

  useEffect(() => {
    const majConnexion = () => {
      try {
        setConnecte(!!sessionStorage.getItem(ADMIN_AUTH_KEY));
      } catch {
        setConnecte(false);
      }
    };
    majConnexion();
    window.addEventListener(ADMIN_AUTH_EVENT, majConnexion);
    return () => window.removeEventListener(ADMIN_AUTH_EVENT, majConnexion);
  }, [pathname]);

  const deconnecter = () => {
    try {
      sessionStorage.removeItem(ADMIN_AUTH_KEY);
    } catch {
      // sessionStorage indisponible : le rechargement de /admin redemande de toute façon le mot de passe
    }
    // Rechargement complet : la page /admin repart de l'écran de connexion.
    window.location.href = "/admin";
  };

  const estActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || !!pathname?.startsWith(`${href}/`);

  return (
    <div className="flex min-h-screen flex-col bg-fond font-corps">
      {connecte && (
        <nav aria-label="Administration" className="border-b border-encre/10 bg-surface print:hidden">
          {/* Sur téléphone : titre et actions sur une ligne, sections sur une seconde
              ligne qui défile à l'horizontale plutôt que de s'empiler. */}
          <div className="mx-auto max-w-7xl px-4 pt-4 md:flex md:items-center md:gap-6 md:pb-4">
            <div className="flex items-center justify-between gap-4 md:contents">
              <span className="font-titre text-xl text-encre">Administration</span>
              <div className="flex items-center gap-4 md:order-last md:ml-auto md:gap-6">
                <Link
                  href="/"
                  aria-label="Voir la boutique"
                  className="flex items-center p-1 text-encre/70 transition-colors hover:text-framboise"
                >
                  <Store className="h-5 w-5 md:mr-2" />
                  <span className="hidden md:inline">Voir la boutique</span>
                </Link>
                <button
                  type="button"
                  onClick={deconnecter}
                  aria-label="Déconnexion"
                  className="flex items-center p-1 text-encre/70 transition-colors hover:text-framboise"
                >
                  <LogOut className="h-5 w-5 md:mr-2" />
                  <span className="hidden md:inline">Déconnexion</span>
                </button>
              </div>
            </div>
            <div ref={rangeeSections} className="-mx-4 mt-2 flex gap-6 overflow-x-auto whitespace-nowrap px-4 md:mx-0 md:mt-0 md:overflow-visible md:px-0">
              {sections.map((section) => (
                <Link
                  key={section.href}
                  href={section.href}
                  aria-current={estActive(section.href, section.exact) ? "page" : undefined}
                  className={`border-b-2 py-2 transition-colors ${
                    estActive(section.href, section.exact)
                      ? "border-framboise text-framboise"
                      : "border-transparent text-encre/70 hover:text-framboise"
                  }`}
                >
                  {section.label}
                </Link>
              ))}
            </div>
          </div>
        </nav>
      )}
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
