import { redirect } from "next/navigation";
import { getRuntime } from "@/infrastructure/composition/runtime";
import { loadTenant } from "@/presentation/http/pages";
import { currentCustomer } from "@/presentation/http/session";
import { CustomerCard } from "@/presentation/ui/portal/CustomerCard";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  const tenant = await loadTenant((await params).slug);
  const slug = tenant.slug.value;
  const id = await currentCustomer(tenant);
  if (!id) redirect(`/t/${slug}`);
  const { container, config } = getRuntime();
  const card = await container.getCustomerCard.execute(tenant, id);
  if (!card.ok) redirect(`/t/${slug}`);
  const { name, timeZone } = tenant.settings.props;
  return (
    <ShopFrame tenant={tenant}>
      <CustomerCard
        slug={slug}
        shopName={name}
        timeZone={timeZone}
        inviteBaseUrl={`${config.appUrl}/t/${slug}`}
        initial={card.value}
      />
    </ShopFrame>
  );
}
