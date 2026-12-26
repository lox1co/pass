import { redirect } from "next/navigation";
import { loadTenant } from "@/presentation/http/pages";
import { currentStaff } from "@/presentation/http/session";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";
import { LoginForm } from "@/presentation/ui/staff/LoginForm";

export default async function LoginPage({ params }: { params: Promise<{ slug: string }> }) {
  const tenant = await loadTenant((await params).slug);
  const slug = tenant.slug.value;
  if (await currentStaff(tenant)) redirect(`/t/${slug}/staff`);
  return (
    <ShopFrame tenant={tenant}>
      <LoginForm slug={slug} />
    </ShopFrame>
  );
}
