import { InvalidValue } from "../shared/DomainError";
import type { StaffId, TenantId } from "../shared/ids";
import { err, ok, type Result } from "../shared/Result";
import { CannotDeactivateOwner } from "./errors";

export type Role = "OWNER" | "STAFF";

export interface StaffState {
  readonly id: StaffId;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly role: Role;
  readonly active: boolean;
  readonly createdAt: Date;
}

export class StaffMember {
  static readonly MIN_PASSWORD_LENGTH = 10;

  private constructor(private state: StaffState) {}

  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  static validatePassword(password: string): Result<string, InvalidValue> {
    if (password.length < StaffMember.MIN_PASSWORD_LENGTH || password.length > 128) {
      return err(new InvalidValue("password", "La contraseña debe tener entre 10 y 128 caracteres."));
    }
    return ok(password);
  }

  static hire(input: Omit<StaffState, "active">): Result<StaffMember, InvalidValue> {
    const name = input.name.trim();
    const email = StaffMember.normalizeEmail(input.email);
    if (name.length < 2 || name.length > 80) {
      return err(new InvalidValue("name", "El nombre debe tener entre 2 y 80 caracteres."));
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      return err(new InvalidValue("email", "El email no es válido."));
    }
    return ok(new StaffMember({ ...input, name, email, active: true }));
  }

  static rehydrate(state: StaffState): StaffMember {
    return new StaffMember(state);
  }

  get snapshot(): StaffState {
    return this.state;
  }

  hasRole(role: Role): boolean {
    return this.state.role === "OWNER" || this.state.role === role;
  }

  deactivate(): Result<void, CannotDeactivateOwner> {
    if (this.state.role === "OWNER") return err(new CannotDeactivateOwner());
    this.state = { ...this.state, active: false };
    return ok(undefined);
  }
}
