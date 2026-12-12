import type { Metadata } from "next";
import { KerohanianAdminClient } from "./kerohanian-admin-client";

export const metadata: Metadata = {
  title: "Kelola Artikel Kerohanian | Admin CGV10",
  description:
    "Pengelolaan artikel dan renungan bidang kerohanian RT 010 / RW 021 Cipta Green Ville.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminKerohanianPage() {
  return <KerohanianAdminClient />;
}
