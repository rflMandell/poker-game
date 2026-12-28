export type MembershipPlanId = 'monthly' | 'annual';

export interface MembershipPlan {
  id: MembershipPlanId;
  name: string;
  priceLabel: string;
  billingPeriodLabel: string;
  durationDays: number;
  badge?: string;
}

export interface MembershipPerk {
  id: string;
  title: string;
  description: string;
}

export interface MembershipEntitlement {
  active: boolean;
  planId: MembershipPlanId | null;
  expiresAt: number | null;
}

export interface MembershipPurchaseResult {
  ok: boolean;
  entitlement: MembershipEntitlement;
  error?: string;
}

/**
 * Billing provider interface ready for StoreKit 2, Google Play Billing,
 * or RevenueCat. 100% Play Money compliant: strictly cosmetic/convenience
 * membership perks — zero real-money chip bundles.
 */
export interface MembershipBillingProvider {
  isAvailable(): boolean;
  getActiveEntitlement(now?: number): Promise<MembershipEntitlement>;
  purchase(planId: MembershipPlanId, now?: number): Promise<MembershipPurchaseResult>;
  restorePurchases(now?: number): Promise<MembershipPurchaseResult>;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const INACTIVE_ENTITLEMENT: MembershipEntitlement = Object.freeze({
  active: false,
  planId: null,
  expiresAt: null,
});

export const MEMBERSHIP_PLANS: readonly MembershipPlan[] = Object.freeze([
  {
    id: 'monthly',
    name: 'Monthly VIP',
    priceLabel: '$2.99 / mo',
    billingPeriodLabel: 'Billed monthly',
    durationDays: 30,
  },
  {
    id: 'annual',
    name: 'Annual VIP',
    priceLabel: '$24.99 / yr',
    billingPeriodLabel: 'Billed annually',
    durationDays: 365,
    badge: 'Best Value',
  },
]);

export const MEMBERSHIP_PERKS: readonly MembershipPerk[] = Object.freeze([
  {
    id: 'ad_free_rewards',
    title: 'Ad-Free Rewards',
    description: 'Claim optional bonus rewards instantly without watching ads.',
  },
  {
    id: 'season_xp_boost',
    title: '+25% Season XP',
    description: 'Progress faster through seasonal cosmetic reward tracks.',
  },
  {
    id: 'vip_cosmetics',
    title: 'VIP Cosmetics Collection',
    description: 'Unlock exclusive card backs, deck faces, chip designs, and table themes.',
  },
]);

function findPlan(planId: MembershipPlanId): MembershipPlan | undefined {
  return MEMBERSHIP_PLANS.find((plan) => plan.id === planId);
}

function normalizeEntitlement(entitlement: MembershipEntitlement, now: number): MembershipEntitlement {
  if (!entitlement.active || entitlement.expiresAt === null || entitlement.expiresAt <= now) {
    return { ...INACTIVE_ENTITLEMENT };
  }
  return {
    active: true,
    planId: entitlement.planId,
    expiresAt: entitlement.expiresAt,
  };
}

/**
 * Local offline fallback provider for development and offline testing.
 * Grants a 30-day (monthly) or 365-day (annual) local entitlement only —
 * never sells chips.
 */
export function createLocalFallbackMembershipProvider(): MembershipBillingProvider {
  let storedEntitlement: MembershipEntitlement = { ...INACTIVE_ENTITLEMENT };

  return {
    isAvailable: () => true,

    async getActiveEntitlement(now: number = Date.now()): Promise<MembershipEntitlement> {
      storedEntitlement = normalizeEntitlement(storedEntitlement, now);
      return { ...storedEntitlement };
    },

    async purchase(
      planId: MembershipPlanId,
      now: number = Date.now(),
    ): Promise<MembershipPurchaseResult> {
      const plan = findPlan(planId);
      if (!plan) {
        return {
          ok: false,
          entitlement: normalizeEntitlement(storedEntitlement, now),
          error: `Unknown membership plan: ${String(planId)}`,
        };
      }

      storedEntitlement = {
        active: true,
        planId: plan.id,
        expiresAt: now + plan.durationDays * MS_PER_DAY,
      };
      return { ok: true, entitlement: { ...storedEntitlement } };
    },

    async restorePurchases(now: number = Date.now()): Promise<MembershipPurchaseResult> {
      storedEntitlement = normalizeEntitlement(storedEntitlement, now);
      return {
        ok: true,
        entitlement: { ...storedEntitlement },
      };
    },
  };
}

export class MembershipService {
  private provider: MembershipBillingProvider;

  constructor(provider: MembershipBillingProvider = createLocalFallbackMembershipProvider()) {
    this.provider = provider;
  }

  static isEntitlementActive(entitlement: MembershipEntitlement, now: number = Date.now()): boolean {
    return entitlement.active && entitlement.expiresAt !== null && entitlement.expiresAt > now;
  }

  setProvider(provider: MembershipBillingProvider | null): void {
    this.provider = provider ?? createLocalFallbackMembershipProvider();
  }

  getPlans(): readonly MembershipPlan[] {
    return MEMBERSHIP_PLANS;
  }

  getPerks(): readonly MembershipPerk[] {
    return MEMBERSHIP_PERKS;
  }

  isAvailable(): boolean {
    try {
      return this.provider.isAvailable();
    } catch {
      return false;
    }
  }

  async getActiveEntitlement(now: number = Date.now()): Promise<MembershipEntitlement> {
    try {
      const entitlement = await this.provider.getActiveEntitlement(now);
      return normalizeEntitlement(entitlement, now);
    } catch {
      return { ...INACTIVE_ENTITLEMENT };
    }
  }

  async purchase(
    planId: MembershipPlanId,
    now: number = Date.now(),
  ): Promise<MembershipPurchaseResult> {
    if (!this.isAvailable()) {
      return {
        ok: false,
        entitlement: { ...INACTIVE_ENTITLEMENT },
        error: 'Membership billing provider is unavailable.',
      };
    }

    try {
      const result = await this.provider.purchase(planId, now);
      return {
        ...result,
        entitlement: normalizeEntitlement(result.entitlement, now),
      };
    } catch (error) {
      return {
        ok: false,
        entitlement: { ...INACTIVE_ENTITLEMENT },
        error: error instanceof Error ? error.message : 'Membership purchase failed.',
      };
    }
  }

  async restorePurchases(now: number = Date.now()): Promise<MembershipPurchaseResult> {
    if (!this.isAvailable()) {
      return {
        ok: false,
        entitlement: { ...INACTIVE_ENTITLEMENT },
        error: 'Membership billing provider is unavailable.',
      };
    }

    try {
      const result = await this.provider.restorePurchases(now);
      return {
        ...result,
        entitlement: normalizeEntitlement(result.entitlement, now),
      };
    } catch (error) {
      return {
        ok: false,
        entitlement: { ...INACTIVE_ENTITLEMENT },
        error: error instanceof Error ? error.message : 'Restore purchases failed.',
      };
    }
  }
}

export const membershipService = new MembershipService();
