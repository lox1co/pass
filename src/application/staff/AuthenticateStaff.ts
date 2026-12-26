import type { DomainError } from "@/domain/shared/DomainError";
import { err, ok, type Result } from "@/domain/shared/Result";
import { InvalidCredentials } from "@/domain/staff/errors";
import { type Role, StaffMember } from "@/domain/staff/StaffMember";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { AttemptLimiter } from "../auth/AttemptLimiter";
import type { SessionIssuer } from "../auth/SessionService";
import type { SessionStore, StaffReader } from "../ports/identity";
import type { PasswordHasher } from "../ports/services";

export interface LoginInput {
  readonly tenant: Tenant;
  readonly email: string;
  readonly password: string;
  readonly clientIp: string;
}

export class AuthenticateStaff {
  constructor(
    private readonly staff: StaffReader,
    private readonly store: SessionStore,
    private readonly sessions: SessionIssuer,
    private readonly passwords: PasswordHasher,
    private readonly limiter: AttemptLimiter,
    private readonly decoyHash: string,
  ) {}

  async execute(input: LoginInput): Promise<Result<{ sessionToken: string; role: Role }, DomainError>> {
    const email = StaffMember.normalizeEmail(input.email);
    const scope = `login:${input.tenant.id}`;
    const allowed = await this.limiter.check(
      { key: `${scope}:ip:${input.clientIp}`, limit: 60, windowSeconds: 900 },
      { key: `${scope}:pair:${email}:${input.clientIp}`, limit: 10, windowSeconds: 900 },
      { key: `${scope}:email:${email}`, limit: 100, windowSeconds: 900 },
    );
    if (!allowed.ok) return allowed;

    const member = await this.staff.findStaffByEmail(input.tenant.id, email);
    const valid = await this.passwords.verify(input.password, member?.snapshot.passwordHash ?? this.decoyHash);
    if (!member?.snapshot.active || !valid) return err(new InvalidCredentials());
    const sessionToken = await this.sessions.forStaff(this.store, input.tenant, member.snapshot.id);
    return ok({ sessionToken, role: member.snapshot.role });
  }
}
