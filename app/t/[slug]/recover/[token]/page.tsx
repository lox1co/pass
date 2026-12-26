import type { Metadata } from "next";
import { loadTenant } from "@/presentation/http/pages";
import { RecoverCard } from "@/presentation/ui/portal/RecoverCard";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function RecoverPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  const tenant = await loadTenant(slug);
  return (
    <ShopFrame tenant={tenant}>
      <RecoverCard slug={tenant.slug.value} token={token} />
    </ShopFrame>
  );
}
