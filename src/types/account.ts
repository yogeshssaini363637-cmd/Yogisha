export type PlanId = "free" | "plus" | "pro";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  priceInr: number;
  durationDays: number;
  tagline: string;
  features: string[];
}

export interface UserSubscription {
  planId: PlanId;
  status: "active" | "suspended";
  startedAt: number;
  expiresAt: number | null;
  utr?: string;
  orderId?: string;
  revokedAt?: number;
  revokedReason?: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  createdAt: number;
  subscription: UserSubscription;
}

export interface UpiOrder {
  id: string;
  userId: string;
  planId: Exclude<PlanId, "free">;
  amountInr: number;
  txnRef: string;
  upiId: string;
  merchantName: string;
  upiUri: string;
  isDemoVpa: boolean;
  status: "pending" | "completed";
  utr?: string;
  createdAt: number;
  completedAt?: number;
}
