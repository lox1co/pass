import { AttemptLimiter } from "@/application/auth/AttemptLimiter";
import { SessionIssuer, SessionService } from "@/application/auth/SessionService";
import { GetCustomerCard } from "@/application/customer/GetCustomerCard";
import { ConsumeRecoveryLink, IssueRecoveryLink } from "@/application/customer/RecoveryLinks";
import { RegisterCustomer } from "@/application/customer/RegisterCustomer";
import { AddStamp } from "@/application/loyalty/AddStamp";
import { FindCustomer } from "@/application/loyalty/FindCustomer";
import { RedeemReward } from "@/application/loyalty/RedeemReward";
import { ReferralBonusService } from "@/application/loyalty/ReferralBonusService";
import { VoidStamp } from "@/application/loyalty/VoidStamp";
import { GetDashboard } from "@/application/metrics/GetDashboard";
import type { Clock } from "@/application/ports/services";
import { AuthenticateStaff } from "@/application/staff/AuthenticateStaff";
import { CreateStaff, DeactivateStaff, ListStaff } from "@/application/staff/ManageStaff";
import { CreateTenant } from "@/application/tenant/CreateTenant";
import { FindTenant } from "@/application/tenant/FindTenant";
import { UpdateTenantSettings } from "@/application/tenant/UpdateTenantSettings";
import { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import type { Database } from "../db/client";
import { createRepositories, PgUnitOfWork } from "../db/PgUnitOfWork";
import { PgMetricsReader } from "../db/repositories/PgMetricsReader";
import { LibPhoneNumberNormalizer } from "../phone/LibPhoneNumberNormalizer";
import { QrCodeRenderer } from "../qr/QrCodeRenderer";
import { ScryptPasswordHasher, SecureTokenGenerator, SystemClock, UuidGenerator } from "../security/crypto";
import { PgRateLimiter } from "../security/PgRateLimiter";

export const createContainer = (db: Database, clock: Clock = new SystemClock()) => {
  const rewards = RewardPolicyRegistry.standard();
  const repos = createRepositories(db, rewards);
  const uow = new PgUnitOfWork(db, rewards);
  const ids = new UuidGenerator();
  const tokens = new SecureTokenGenerator();
  const passwords = new ScryptPasswordHasher();
  const phones = new LibPhoneNumberNormalizer();
  const qr = new QrCodeRenderer();
  const limiter = new AttemptLimiter(new PgRateLimiter(db), clock);
  const issuer = new SessionIssuer(tokens, clock);
  const bonuses = new ReferralBonusService(ids);

  return {
    qr,
    sessions: new SessionService(repos.sessions, repos.staff, tokens, clock),
    findTenant: new FindTenant(repos.tenants),
    createTenant: new CreateTenant(uow, rewards, passwords, ids, clock),
    updateTenantSettings: new UpdateTenantSettings(repos.tenants, rewards),
    registerCustomer: new RegisterCustomer(uow, phones, issuer, limiter, ids, tokens, clock),
    getCustomerCard: new GetCustomerCard(repos.customers, repos.cards, repos.referrals, repos.cards, qr, clock),
    issueRecoveryLink: new IssueRecoveryLink(repos.customers, repos.recovery, tokens, clock),
    consumeRecoveryLink: new ConsumeRecoveryLink(uow, issuer, limiter, tokens, clock),
    findCustomer: new FindCustomer(repos.customers, repos.customers, repos.cards, repos.referrals, phones),
    addStamp: new AddStamp(uow, bonuses, ids, clock),
    voidStamp: new VoidStamp(uow, bonuses, ids, clock),
    redeemReward: new RedeemReward(uow, ids, clock),
    authenticateStaff: new AuthenticateStaff(
      repos.staff,
      repos.sessions,
      issuer,
      passwords,
      limiter,
      ScryptPasswordHasher.DECOY_HASH,
    ),
    listStaff: new ListStaff(repos.staff),
    createStaff: new CreateStaff(repos.staff, passwords, ids, clock),
    deactivateStaff: new DeactivateStaff(repos.staff, repos.staff, repos.sessions),
    getDashboard: new GetDashboard(new PgMetricsReader(db), repos.cards, clock),
  };
};

export type Container = ReturnType<typeof createContainer>;
