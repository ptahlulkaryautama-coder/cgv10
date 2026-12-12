import type { Metadata } from "next";
import { PageShell } from "../components/portal";
import { KerohanianClient } from "./kerohanian-client";

export const metadata: Metadata = {
  title: "Kerohanian & Renungan Warga RT 010 | CGV10",
  description:
    "Artikel keagamaan, renungan iman, dan catatan kerukunan warga lintas agama di lingkungan RT 010 / RW 021 Cipta Green Ville.",
  openGraph: {
    title: "Kerohanian & Renungan Warga RT 010 | Portal Warga CGV10",
    description:
      "Baca artikel kerohanian, renungan iman, dan inspirasi kerukunan warga di lingkungan Cipta Green Ville.",
    url: "https://portalwargacgv.id/kerohanian/",
    siteName: "Portal Warga CGV10",
    locale: "id_ID",
    type: "website",
  },
};

export default function KerohanianPage() {
  return (
    <PageShell>
      <KerohanianClient />
    </PageShell>
  );
}
