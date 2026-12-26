import { redirect } from "next/navigation";
import { loadTenant } from "@/presentation/http/pages";
import { currentCustomer } from "@/presentation/http/session";
import { RegisterForm } from "@/presentation/ui/portal/RegisterForm";
import { StampGrid } from "@/presentation/ui/portal/StampGrid";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";

interface Props {
  readonly params: Promise<{ slug: string }>;
  readonly searchParams: Promise<{ ref?: string | string[] }>;
}

export default async function RegisterPage({ params, searchParams }: Props) {
  const tenant = await loadTenant((await params).slug);
  const slug = tenant.slug.value;
  if (await currentCustomer(tenant)) redirect(`/t/${slug}/card`);
  const { ref } = await searchParams;
  const { reward } = tenant.settings;
  const required = reward.requiredStamps.value;
  return (
    <ShopFrame tenant={tenant}>
      <div className="stack loose">
        <section className="loyalty-card">
          <h1>{reward.describe().label}</h1>
          <p>al completar {required === 1 ? "1 sello" : `${required} sellos`}</p>
          <StampGrid balance={0} required={required} />
        </section>
        <section className="panel stack">
          <h2>Crea tu tarjeta</h2>
          <RegisterForm slug={slug} referralCode={typeof ref === "string" ? ref.slice(0, 20) : ""} />
        </section>
        <p className="muted center">¿Ya tienes tarjeta? Pide en caja un QR para abrirla en este dispositivo.</p>
      </div>
    </ShopFrame>
  );
}
