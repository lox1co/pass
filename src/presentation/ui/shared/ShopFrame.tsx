import type { ReactNode } from "react";
import type { Tenant } from "@/domain/tenant/Tenant";
import { brandStyle } from "./brand";

interface Props {
  readonly tenant: Tenant;
  readonly wide?: boolean;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

export const ShopFrame = ({ tenant, wide = false, actions, children }: Props) => {
  const { name, primaryColor, logoUrl } = tenant.settings.props;
  return (
    <div className="shop" style={brandStyle(primaryColor)}>
      <header className={wide ? "shop-header wide" : "shop-header"}>
        <div className="shop-id">
          {logoUrl ? (
            <img className="logo" src={logoUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            <span className="logo" aria-hidden="true">
              {initials(name)}
            </span>
          )}
          <strong>{name}</strong>
        </div>
        {actions}
      </header>
      <main className={wide ? "wide" : undefined}>{children}</main>
    </div>
  );
};
