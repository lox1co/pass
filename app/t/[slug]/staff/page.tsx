import { loadStaff, loadTenant } from "@/presentation/http/pages";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";
import { StaffDesk } from "@/presentation/ui/staff/StaffDesk";
import { StaffNav } from "@/presentation/ui/staff/StaffNav";

export default async function StaffPage({ params }: { params: Promise<{ slug: string }> }) {
  const tenant = await loadTenant((await params).slug);
  const actor = await loadStaff(tenant);
  const slug = tenant.slug.value;
  return (
    <ShopFrame tenant={tenant} actions={<StaffNav slug={slug} owner={actor.role === "OWNER"} current="staff" />}>
      <StaffDesk slug={slug} timeZone={tenant.settings.props.timeZone} />
    </ShopFrame>
  );
}
