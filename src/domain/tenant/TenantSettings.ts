import { MinimumIntervalCooldown, type StampCooldownPolicy } from "../loyalty/StampCooldownPolicy";
import { StampCount } from "../loyalty/StampCount";
import { MonthlyStampCapPolicy, type ReferralCapPolicy } from "../referral/ReferralCapPolicy";
import type { RewardPolicy } from "../reward/RewardPolicy";
import type { RewardPolicyRegistry } from "../reward/RewardPolicyRegistry";
import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";

export interface TenantSettingsProps {
  readonly name: string;
  readonly primaryColor: string;
  readonly logoUrl: string | null;
  readonly countryCode: string;
  readonly timeZone: string;
  readonly privacyContact: string;
  readonly requiredStamps: number;
  readonly rewardType: string;
  readonly rewardValue: string;
  readonly stampCooldownMinutes: number;
  readonly referralBonusStamps: number;
  readonly monthlyReferralStampCap: number;
  readonly regularMinVisits: number;
  readonly regularWindowDays: number;
  readonly customerSessionDays: number;
  readonly staffSessionHours: number;
  readonly recoveryLinkMinutes: number;
}

type NumericField = {
  [K in keyof TenantSettingsProps]: TenantSettingsProps[K] extends number ? K : never;
}[keyof TenantSettingsProps];

export const SETTING_LIMITS: Readonly<Record<NumericField, readonly [min: number, max: number]>> = {
  requiredStamps: [1, 50],
  stampCooldownMinutes: [0, 1440],
  referralBonusStamps: [0, 20],
  monthlyReferralStampCap: [0, 200],
  regularMinVisits: [2, 60],
  regularWindowDays: [1, 365],
  customerSessionDays: [1, 365],
  staffSessionHours: [1, 720],
  recoveryLinkMinutes: [5, 60],
};

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const isHttpsUrl = (value: string): boolean => URL.canParse(value) && new URL(value).protocol === "https:";

const firstProblem = (props: TenantSettingsProps): InvalidValue | null => {
  if (props.name.trim().length < 2 || props.name.length > 80) {
    return new InvalidValue("name", "El nombre debe tener entre 2 y 80 caracteres.");
  }
  if (!/^#[0-9a-f]{6}$/i.test(props.primaryColor)) {
    return new InvalidValue("primaryColor", "El color debe tener el formato #RRGGBB.");
  }
  if (props.logoUrl !== null && !isHttpsUrl(props.logoUrl)) {
    return new InvalidValue("logoUrl", "El logo debe ser un enlace https.");
  }
  if (!/^[A-Z]{2}$/.test(props.countryCode)) {
    return new InvalidValue("countryCode", "El país debe ser un código de dos letras.");
  }
  if (!isTimeZone(props.timeZone)) return new InvalidValue("timeZone", "La zona horaria no es válida.");
  if (props.privacyContact.trim().length < 5 || props.privacyContact.length > 200) {
    return new InvalidValue("privacyContact", "Indica un contacto de privacidad (5 a 200 caracteres).");
  }
  for (const [field, [min, max]] of Object.entries(SETTING_LIMITS)) {
    const value = props[field as NumericField];
    if (!Number.isInteger(value) || value < min || value > max) {
      return new InvalidValue(field, `El valor debe ser un entero entre ${min} y ${max}.`);
    }
  }
  return null;
};

export class TenantSettings {
  private constructor(
    readonly props: TenantSettingsProps,
    readonly reward: RewardPolicy,
  ) {}

  static create(props: TenantSettingsProps, rewards: RewardPolicyRegistry): Result<TenantSettings, InvalidValue> {
    const problem = firstProblem(props);
    if (problem) return err(problem);
    const required = StampCount.rehydrate(props.requiredStamps);
    const reward = rewards.resolve(props.rewardType, required, props.rewardValue);
    if (!reward.ok) return reward;
    return ok(new TenantSettings({ ...props, name: props.name.trim() }, reward.value));
  }

  get cooldown(): StampCooldownPolicy {
    return new MinimumIntervalCooldown(this.props.stampCooldownMinutes);
  }

  get referralBonus(): StampCount {
    return StampCount.rehydrate(this.props.referralBonusStamps);
  }

  get referralCap(): ReferralCapPolicy {
    return new MonthlyStampCapPolicy(StampCount.rehydrate(this.props.monthlyReferralStampCap));
  }
}
