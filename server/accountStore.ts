import crypto from "crypto";
import fs from "fs";
import path from "path";

export type PlanId = "free" | "plus" | "pro";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  priceInr: number;
  durationDays: number;
  tagline: string;
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    priceInr: 0,
    durationDays: 0,
    tagline: "Everyday Hindi voice & instant chat",
    features: [
      "Real-time Hindi Voice companion",
      "Instant Q&A chat & Write Studio",
      "Camera, Photos, Video & File analysis",
    ],
  },
  plus: {
    id: "plus",
    name: "Plus",
    priceInr: 199,
    durationDays: 30,
    tagline: "Faster priority & smart web plugins",
    features: [
      "Everything in Free",
      "Priority low-latency response lane",
      "Live Web Search plugins & Think Harder",
      "Unlimited saved chat history & pins",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceInr: 499,
    durationDays: 30,
    tagline: "Full power workspace & deep context",
    features: [
      "Everything in Plus",
      "Extended multi-turn reasoning & files",
      "All custom Aura themes & early features",
      "Priority UPI billing & invoice history",
    ],
  },
};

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

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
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

interface AccountDatabase {
  users: StoredUser[];
  orders: UpiOrder[];
}

const DATA_DIR = path.resolve(process.cwd(), ".data");
const STORE_FILE = path.join(DATA_DIR, "vesper_accounts.json");

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

function ensureStore(): AccountDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    const initial: AccountDatabase = { users: [], orders: [] };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<AccountDatabase>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch {
    return { users: [], orders: [] };
  }
}

function writeStore(db: AccountDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempPath = `${STORE_FILE}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tempPath, STORE_FILE);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const expectedBuf = Buffer.from(hashHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payloadB64)
    .digest("base64url");

  const actualBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as { sub?: string; exp?: number };
    if (
      typeof parsed.sub === "string" &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    ) {
      return parsed.sub;
    }
    return null;
  } catch {
    return null;
  }
}

export function toPublicUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    subscription: user.subscription,
  };
}

export function registerUser(
  emailRaw: string,
  password: string,
  nameRaw?: string
) {
  const email = emailRaw.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email) || email.length > 120) {
    throw new Error("Please enter a valid email address.");
  }
  if (password.length < 6 || password.length > 128) {
    throw new Error("Password must be between 6 and 128 characters.");
  }

  const db = ensureStore();
  if (db.users.some((u) => u.email === email)) {
    throw new Error("An account with this email already exists. Please sign in.");
  }

  const defaultName = email.split("@")[0].slice(0, 30);
  const name = (nameRaw ?? "").trim().slice(0, 60) || defaultName;

  const user: StoredUser = {
    id: `usr_${crypto.randomBytes(8).toString("hex")}`,
    email,
    name,
    passwordHash: hashPassword(password),
    createdAt: Date.now(),
    subscription: {
      planId: "free",
      status: "active",
      startedAt: Date.now(),
      expiresAt: null,
    },
  };

  db.users.push(user);
  writeStore(db);

  return {
    user: toPublicUser(user),
    token: signSessionToken(user.id),
  };
}

export function loginUser(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) {
    throw new Error("Email and password are required.");
  }

  const db = ensureStore();
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new Error("Invalid email or password.");
  }

  // Downgrade expired paid plan to free automatically (only when active)
  if (
    user.subscription.status === "active" &&
    user.subscription.planId !== "free" &&
    user.subscription.expiresAt &&
    user.subscription.expiresAt < Date.now()
  ) {
    user.subscription = {
      planId: "free",
      status: "active",
      startedAt: Date.now(),
      expiresAt: null,
    };
    writeStore(db);
  }

  return {
    user: toPublicUser(user),
    token: signSessionToken(user.id),
  };
}

export function getUserById(userId: string) {
  const db = ensureStore();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  if (
    user.subscription.status === "active" &&
    user.subscription.planId !== "free" &&
    user.subscription.expiresAt &&
    user.subscription.expiresAt < Date.now()
  ) {
    user.subscription = {
      planId: "free",
      status: "active",
      startedAt: Date.now(),
      expiresAt: null,
    };
    writeStore(db);
  }

  const orders = db.orders
    .filter((o) => o.userId === userId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 10);

  return {
    user: toPublicUser(user),
    orders,
  };
}

export function createUpiSubscriptionOrder(
  userId: string,
  planId: Exclude<PlanId, "free">
): UpiOrder {
  const plan = SUBSCRIPTION_PLANS[planId];
  if (!plan || plan.priceInr <= 0) {
    throw new Error("Invalid subscription plan selected.");
  }

  const db = ensureStore();
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    throw new Error("Account not found.");
  }

  if (user.subscription.status === "suspended") {
    throw new Error(
      user.subscription.revokedReason ||
        "नियम उल्लंघन के कारण आपका सब्सक्रिप्शन बंद कर दिया गया है।"
    );
  }

  const envUpi = process.env.MERCHANT_UPI_ID?.trim();
  const upiId = envUpi || "yogisha.ai@upi";
  const merchantName = process.env.MERCHANT_NAME?.trim() || "Yogisha AI";
  const txnRef = `YGS${Date.now().toString(36).toUpperCase()}${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const params = new URLSearchParams({
    pa: upiId,
    pn: merchantName,
    tr: txnRef,
    tn: `Yogisha ${plan.name} Subscription`,
    am: plan.priceInr.toFixed(2),
    cu: "INR",
  });

  const order: UpiOrder = {
    id: `ord_${crypto.randomBytes(8).toString("hex")}`,
    userId,
    planId,
    amountInr: plan.priceInr,
    txnRef,
    upiId,
    merchantName,
    upiUri: `upi://pay?${params.toString()}`,
    isDemoVpa: !envUpi,
    status: "pending",
    createdAt: Date.now(),
  };

  db.orders.push(order);
  writeStore(db);
  return order;
}

export function confirmUpiSubscriptionOrder(
  userId: string,
  orderId: string,
  utrRaw: string
) {
  const utr = utrRaw.trim().toUpperCase();
  if (!/^[A-Z0-9]{8,24}$/.test(utr)) {
    throw new Error(
      "Please enter a valid 8–24 character UPI UTR / Transaction Reference ID."
    );
  }

  const db = ensureStore();
  const order = db.orders.find((o) => o.id === orderId && o.userId === userId);
  if (!order) {
    throw new Error("Subscription order not found.");
  }

  if (order.status === "completed") {
    const existingUser = db.users.find((u) => u.id === userId);
    if (!existingUser) throw new Error("Account not found.");
    return {
      order,
      user: toPublicUser(existingUser),
    };
  }

  const duplicateUtr = db.orders.some(
    (o) => o.status === "completed" && o.utr === utr && o.id !== order.id
  );
  if (duplicateUtr) {
    throw new Error("This UTR / Transaction ID has already been used.");
  }

  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    throw new Error("Account not found.");
  }

  const plan = SUBSCRIPTION_PLANS[order.planId];
  const now = Date.now();
  const expiresAt = now + plan.durationDays * 24 * 60 * 60 * 1000;

  order.status = "completed";
  order.utr = utr;
  order.completedAt = now;

  user.subscription = {
    planId: order.planId,
    status: "active",
    startedAt: now,
    expiresAt,
    utr,
    orderId: order.id,
  };

  writeStore(db);

  return {
    order,
    user: toPublicUser(user),
  };
}

export function revokeUserSubscription(userId: string, reason: string) {
  const db = ensureStore();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  user.subscription = {
    planId: "free",
    status: "suspended",
    startedAt: user.subscription.startedAt,
    expiresAt: null,
    revokedAt: Date.now(),
    revokedReason: reason,
  };

  writeStore(db);
  return toPublicUser(user);
}
