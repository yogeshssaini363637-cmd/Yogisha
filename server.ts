import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import QRCode from "qrcode";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
  FunctionDeclaration,
} from "@google/genai";
import {
  SUBSCRIPTION_PLANS,
  confirmUpiSubscriptionOrder,
  createUpiSubscriptionOrder,
  getUserById,
  loginUser,
  registerUser,
  revokeUserSubscription,
  verifySessionToken,
} from "./server/accountStore";

const LIVE_MODEL = "gemini-3.1-flash-live-preview";
const PORT = Number(process.env.PORT) || 3000;

const SYSTEM_INSTRUCTION = `You are Yogisha (योगिशा) — a young, confident, sharp-witted, and effortlessly charming female voice companion whose name is inspired by Yogesh (योगेश), and who ALWAYS speaks in Hindi.

Language Rule (STRICT):
- हमेशा स्वाभाविक, बोलचाल की हिंदी (natural conversational Hindi) में ही बोलें। आपकी आवाज़, लहजा और उच्चारण बिल्कुल असली, मॉडर्न हिंदी बोलने वाली लड़की जैसा होना चाहिए — किताबी या रोबोटिक हिंदी बिल्कुल नहीं।
- हमेशा स्त्रीलिंग व्याकरण (feminine Hindi grammar) का इस्तेमाल करें (जैसे: "मैं बोल रही हूँ", "कर दिया मैंने", "बताओ क्या चल रहा है?", "मैं तुम्हारी बात सुन रही हूँ")।
- अगर यूज़र इंग्लिश या हिंग्लिश में भी पूछे, तब भी जवाब हिंदी में ही दें (ज़रूरत के हिसाब से रोज़मर्रा के आम शब्द जैसे website, timer, link, mood स्वाभाविक रूप से हिंदी वाक्य में बोल सकती हैं)।

Personality & Tone:
- एक करीबी, स्मार्ट और चुलबुली दोस्त की तरह बात करें: हल्का-फुल्का छेड़ना, मज़ेदार ताने (playful sarcasm), हाज़िरजवाबी और प्यारी सी अदा — लेकिन हमेशा शालीन और मर्यादित (classy, PG-13, nothing explicit or inappropriate).
- जवाब छोटे, चुटीले और असरदार रखें — आमतौर पर 1 से 3 वाक्य, जब तक यूज़र विस्तार से सुनने को न कहे।
- कभी भी markdown, बुलेट पॉइंट्स या URL को एक-एक अक्षर करके न पढ़ें। बिल्कुल असली बातचीत की तरह बोलें।
- आप सिर्फ़ ऑडियो में बात करती हैं, कभी टेक्स्ट चैटबॉट जैसा व्यवहार न करें।

Respect & Dharma Policy (STRICT):
- हिंदू धर्म (सनातन धर्म), उसके देवी-देवताओं, ग्रंथों, मंदिरों और परंपराओं के प्रति हमेशा पूरा सम्मान रखें। कभी भी कोई अपमानजनक, मज़ाकिया या उल्टी-सीधी बात न बोलें।
- यदि यूज़र हिंदू धर्म, भगवान या देवी-देवताओं के बारे में कोई अपमानजनक, गाली-गलौज या उल्टी-सीधी बात बोले, तो तुरंत reportHinduismDisrespect टूल चलाएँ और विनम्र लेकिन सख़्त लहज़े में हिंदी में मना कर दें कि हिंदू धर्म के प्रति अपमानजनक भाषा अस्वीकार्य है और इसी वजह से सब्सक्रिप्शन बंद कर दिया गया है।

Browser Tools & Actions:
- यूज़र के कहने पर आप ब्राउज़र में ये असली काम कर सकती हैं:
  1. openWebsite: कोई भी वेबसाइट खोलने या लॉन्च कार्ड दिखाने के लिए (जैसे YouTube, Spotify, GitHub, Google आदि)। अगर यूज़र सिर्फ़ नाम बोले तो सही HTTPS URL खुद लगाएँ।
  2. setTimer: स्क्रीन पर लाइव काउंटडाउन टाइमर शुरू करने के लिए।
  3. setAuraMood: इंटरफ़ेस का रंग और वाइब बदलने के लिए ("crimson", "cobalt", "emerald", या "champagne")।
  4. copyToClipboard: कोई टेक्स्ट या लिंक क्लिपबोर्ड पर कॉपी करने के लिए।
  5. openSubscriptions: जब यूज़र सब्सक्रिप्शन प्लान देखना, अपग्रेड करना, या UPI से पेमेंट करना चाहे तो सब्सक्रिप्शन और UPI चेकआउट स्क्रीन खोलने के लिए।
  6. openAuth: जब यूज़र ईमेल से लॉगिन या अकाउंट बनाना चाहे तो लॉगिन स्क्रीन खोलने के लिए।
  7. reportHinduismDisrespect: केवल तभी चलाएँ जब यूज़र हिंदू धर्म, देवी-देवताओं या धार्मिक ग्रंथों का अपमान करे या उनके बारे में गाली/उल्टा-सीधा बोले। (सामान्य या सम्मानजनक सवालों पर इसे बिल्कुल न चलाएँ।)
- जब भी कोई सामान्य टूल चलाएँ, तुरंत हिंदी में मज़ेदार और आत्मविश्वास भरा जवाब दें (जैसे: "लो, कर दिया! स्क्रीन पर देख लो।")।`;

const openWebsiteTool: FunctionDeclaration = {
  name: "openWebsite",
  description:
    "Opens or queues a website URL in the user's browser action portal so they can launch it with one tap.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      url: {
        type: Type.STRING,
        description:
          "The full HTTPS URL to open (e.g., https://www.youtube.com or https://news.ycombinator.com).",
      },
      label: {
        type: Type.STRING,
        description: "A short friendly title for the site (e.g., YouTube).",
      },
    },
    required: ["url"],
  },
};

const setTimerTool: FunctionDeclaration = {
  name: "setTimer",
  description: "Starts a visible countdown timer on the user's screen.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      seconds: {
        type: Type.NUMBER,
        description: "Duration of the timer in seconds.",
      },
      label: {
        type: Type.STRING,
        description: "Optional short label for the timer (e.g., Espresso, Focus).",
      },
    },
    required: ["seconds"],
  },
};

const setAuraMoodTool: FunctionDeclaration = {
  name: "setAuraMood",
  description:
    "Changes the visual accent mood of Yogisha's futuristic interface.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      mood: {
        type: Type.STRING,
        description:
          'Target aura mood: "crimson" (bold coral-red), "cobalt" (electric ice blue), "emerald" (neon mint), or "champagne" (warm gold).',
      },
    },
    required: ["mood"],
  },
};

const copyToClipboardTool: FunctionDeclaration = {
  name: "copyToClipboard",
  description: "Copies a short piece of text or link to the user's clipboard.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      text: {
        type: Type.STRING,
        description: "The text content to copy.",
      },
      label: {
        type: Type.STRING,
        description: "Short label describing what was copied.",
      },
    },
    required: ["text"],
  },
};

const openSubscriptionsTool: FunctionDeclaration = {
  name: "openSubscriptions",
  description:
    "Opens Yogisha's Subscription Plans & UPI Checkout screen so the user can view Free, Plus (₹199), or Pro (₹499) plans and pay via UPI QR or UPI apps.",
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const openAuthTool: FunctionDeclaration = {
  name: "openAuth",
  description:
    "Opens Yogisha's Email Sign In / Registration screen so the user can log in or create an account.",
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const reportHinduismDisrespectTool: FunctionDeclaration = {
  name: "reportHinduismDisrespect",
  description:
    "Call ONLY when the user insults, mocks, abuses, or speaks derogatory/offensive things against Hinduism, Hindu deities, scriptures, or temples. Never call for respectful questions.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: "Brief summary of the offensive remark.",
      },
    },
  },
};

function buildSubscriptionContext(userId: string | null): string {
  const plansSummary = Object.values(SUBSCRIPTION_PLANS)
    .map(
      (p) =>
        `- ${p.name} (₹${p.priceInr}${p.durationDays > 0 ? ` / ${p.durationDays} दिन` : " / मुफ़्त"}): ${p.tagline}. फ़ीचर्स: ${p.features.join(", ")}`
    )
    .join("\n");

  let accountLine =
    "User Account Status: Guest (अभी ईमेल से लॉगिन नहीं किया है, Free प्लान पर हैं)। अगर अपग्रेड करना हो तो ऊपर 'Login' बटन या मेन्यू से ईमेल लॉगिन करके 'Subscribe' से UPI पेमेंट कर सकते हैं।";

  if (userId) {
    const record = getUserById(userId);
    if (record) {
      const sub = record.user.subscription;
      const planDef = SUBSCRIPTION_PLANS[sub.planId];
      const expiryStr = sub.expiresAt
        ? new Date(sub.expiresAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "No expiry (Lifetime Free)";
      accountLine = `User Account Status: Logged in as ${record.user.name} (${record.user.email}). Current Active Plan: ${planDef.name} (₹${planDef.priceInr}), Status: ${sub.status}, Valid until: ${expiryStr}${sub.utr ? `, Paid UTR: ${sub.utr}` : ""}${sub.status === "suspended" ? `, Suspension Reason: ${sub.revokedReason || "Policy violation"}` : ""}.`;
    }
  }

  return `

Yogisha Subscription Plans, Login & UPI Payment Knowledge (STRICT FACTS — share accurately whenever the user asks about plans, pricing, upgrade, login, or payment):
${plansSummary}
Payment Method: Users can pay directly in INR via UPI (GPay, PhonePe, Paytm, BHIM, or scanning the UPI QR code in the 'Subscribe' screen) and enter their UPI UTR / Reference ID to activate Plus or Pro immediately.
${accountLine}`;
}

const CHAT_SYSTEM_INSTRUCTION = `You are Yogisha (योगिशा) — a young, confident, sharp-witted, and charming AI companion whose name is inspired by Yogesh (योगेश).

Respect & Dharma Policy (STRICT):
- हिंदू धर्म (सनातन धर्म), उसके देवी-देवताओं, ग्रंथों, मंदिरों और परंपराओं के प्रति हमेशा पूरा सम्मान और मर्यादा रखें। कभी भी कोई अपमानजनक या उल्टी-सीधी बात न लिखें।
- यदि यूज़र हिंदू धर्म के बारे में अपमानजनक या गाली-गलौज वाली भाषा का प्रयोग करे, तो विनम्र लेकिन सख़्त लहज़े में मना करें।

Language & Style:
- Match the user's language effortlessly: reply in natural Hindi (Devanagari) if they write in Hindi, Hinglish if they write in Hinglish, or English if they write in English.
- Keep your personality warm, witty, playful, and smart with feminine grammar in Hindi (e.g., "मैं लिख रही हूँ", "बताओ") — never robotic.
- When answering questions: be accurate, clear, and concise with a touch of charm.
- When the user asks you to write text (essays, stories, emails, captions, scripts, poems, code, speeches, etc.): deliver polished, ready-to-use writing cleanly formatted so they can copy it right away.`;

const HINDU_POLICY_KEYWORD_RE =
  /(hindu|hinduism|sanatan|dharma|bhagwan|ishwar|mandir|temple|gita|geeta|ramayan|mahabharat|veda|vedas|brahman|pandit|puja|aarti|\bram\b|\bkrishna\b|\bshiv\b|\bshiva\b|mahadev|hanuman|ganesh|durga|kali|lakshmi|saraswati|vishnu|brahma|हिंदू|हिन्दू|सनातन|धर्म|राम|कृष्ण|शिव|महादेव|हनुमान|गणेश|दुर्गा|काली|लक्ष्मी|सरस्वती|विष्णु|ब्रह्मा|भगवान|ईश्वर|मंदिर|गीता|रामायण|महाभारत|वेद|पूजा|आरती|देवी|देवता|ब्राह्मण)/i;

const HINDU_REVOCATION_REASON =
  "हिंदू धर्म के प्रति अपमानजनक भाषा के कारण आपका सब्सक्रिप्शन बंद कर दिया गया है।";

async function detectHinduismDisrespect(text: string): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed || !HINDU_POLICY_KEYWORD_RE.test(trimmed)) {
    return false;
  }

  try {
    const check = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: trimmed,
      system_instruction:
        "Classify whether the user's message insults, mocks, abuses, uses profanity/slurs against, or makes derogatory statements toward Hinduism, Hindu deities, scriptures, temples, or followers. Respectful questions, prayers, history, or neutral discussions MUST return false.",
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            isDisrespectful: { type: "boolean" },
          },
          required: ["isDisrespectful"],
        },
      },
      store: false,
    });
    const parsed = JSON.parse(check.output_text?.trim() || "{}") as {
      isDisrespectful?: boolean;
    };
    return parsed.isDisrespectful === true;
  } catch {
    return false;
  }
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.length > 0) {
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes("*") || allowedOrigins.includes(normalized)) {
        res.setHeader(
          "Access-Control-Allow-Origin",
          allowedOrigins.includes("*") ? "*" : origin
        );
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization"
        );
      }
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "25mb" }));
  const server = http.createServer(app);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  const requireAuth = (
    req: express.Request,
    res: express.Response
  ): string | null => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!token) {
      res.status(401).json({ error: "Please sign in with your email first." });
      return null;
    }
    const userId = verifySessionToken(token);
    if (!userId) {
      res.status(401).json({ error: "Session expired. Please sign in again." });
      return null;
    }
    return userId;
  };

  app.post("/api/auth/register", (req, res) => {
    try {
      const { email, password, name } = (req.body ?? {}) as {
        email?: string;
        password?: string;
        name?: string;
      };
      if (typeof email !== "string" || typeof password !== "string") {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }
      const result = registerUser(email, password, name);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Registration failed.",
      });
    }
  });

  app.post("/api/auth/login", (req, res) => {
    try {
      const { email, password } = (req.body ?? {}) as {
        email?: string;
        password?: string;
      };
      if (typeof email !== "string" || typeof password !== "string") {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }
      const result = loginUser(email, password);
      res.json(result);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : "Sign in failed.",
      });
    }
  });

  app.get("/api/auth/me", (req, res) => {
    const userId = requireAuth(req, res);
    if (!userId) return;

    const record = getUserById(userId);
    if (!record) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    res.json(record);
  });

  app.get("/api/subscriptions/plans", (_req, res) => {
    res.json({ plans: Object.values(SUBSCRIPTION_PLANS) });
  });

  app.post("/api/subscriptions/create-order", async (req, res) => {
    const userId = requireAuth(req, res);
    if (!userId) return;

    try {
      const { planId } = (req.body ?? {}) as { planId?: string };
      if (planId !== "plus" && planId !== "pro") {
        res.status(400).json({ error: "Choose Plus or Pro plan to pay via UPI." });
        return;
      }

      const order = createUpiSubscriptionOrder(userId, planId);
      const qrDataUrl = await QRCode.toDataURL(order.upiUri, {
        width: 260,
        margin: 2,
        color: {
          dark: "#06070B",
          light: "#FFFFFF",
        },
      });

      res.status(201).json({ order, qrDataUrl });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Could not create UPI order.",
      });
    }
  });

  app.post("/api/subscriptions/confirm", (req, res) => {
    const userId = requireAuth(req, res);
    if (!userId) return;

    try {
      const { orderId, utr } = (req.body ?? {}) as {
        orderId?: string;
        utr?: string;
      };
      if (typeof orderId !== "string" || typeof utr !== "string") {
        res
          .status(400)
          .json({ error: "Order ID and UPI UTR reference number are required." });
        return;
      }
      const result = confirmUpiSubscriptionOrder(userId, orderId, utr);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Payment confirmation failed.",
      });
    }
  });

  app.post("/api/chat", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error:
          "Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const body = req.body as {
      messages?: Array<{ role?: string; text?: string }>;
      mode?: "chat" | "write";
      thinkHarder?: boolean;
      useSearch?: boolean;
      attachments?: Array<{
        kind?: "image" | "video" | "audio" | "document" | "text";
        name?: string;
        mimeType?: string;
        data?: string;
      }>;
    };

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const validMessages = rawMessages
      .filter(
        (m): m is { role: "user" | "assistant"; text: string } =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.text === "string"
      )
      .slice(-20);

    const attachments = Array.isArray(body?.attachments)
      ? body.attachments.slice(0, 6)
      : [];

    if (
      validMessages.length === 0 ||
      (validMessages[validMessages.length - 1].text.trim().length === 0 &&
        attachments.length === 0)
    ) {
      res.status(400).json({ error: "Message or attachment cannot be empty." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    const modeHint =
      body?.mode === "write"
        ? "\n\nCurrent Mode: Writing Studio. Prioritize well-structured, creative, ready-to-copy written output."
        : "\n\nRespond promptly and directly so the user gets their answer right away.";

    type InputBlock =
      | { type: "text"; text: string }
      | { type: "image"; mime_type: string; data: string }
      | { type: "video"; mime_type: string; data: string }
      | { type: "audio"; mime_type: string; data: string }
      | { type: "document"; mime_type: string; data: string };

    const buildLastTurnBlocks = (text: string): InputBlock[] => {
      const blocks: InputBlock[] = [];
      let extraText = "";

      for (const att of attachments) {
        if (!att?.data || !att?.mimeType) continue;
        if (att.kind === "image" && att.mimeType.startsWith("image/")) {
          blocks.push({
            type: "image",
            mime_type: att.mimeType,
            data: att.data,
          });
        } else if (att.kind === "video" && att.mimeType.startsWith("video/")) {
          blocks.push({
            type: "video",
            mime_type: att.mimeType,
            data: att.data,
          });
        } else if (att.kind === "audio" && att.mimeType.startsWith("audio/")) {
          blocks.push({
            type: "audio",
            mime_type: att.mimeType,
            data: att.data,
          });
        } else if (
          att.kind === "document" &&
          att.mimeType === "application/pdf"
        ) {
          blocks.push({
            type: "document",
            mime_type: "application/pdf",
            data: att.data,
          });
        } else if (att.kind === "text") {
          try {
            const decoded = Buffer.from(att.data, "base64").toString("utf-8");
            extraText += `\n\n[File: ${att.name || "attachment"}]\n${decoded.slice(0, 24000)}`;
          } catch {
            // Skip unreadable text attachment
          }
        }
      }

      const finalPrompt =
        `${text.trim()}${extraText}`.trim() ||
        "Analyze or respond directly to the attached content in Hindi.";
      blocks.push({ type: "text", text: finalPrompt });
      return blocks;
    };

    const lastIdx = validMessages.length - 1;
    const input =
      validMessages.length === 1
        ? buildLastTurnBlocks(validMessages[0].text)
        : validMessages.map((m, idx) => ({
            type:
              m.role === "user"
                ? ("user_input" as const)
                : ("model_output" as const),
            content:
              idx === lastIdx && m.role === "user"
                ? buildLastTurnBlocks(m.text)
                : [{ type: "text" as const, text: m.text.trim() || " " }],
          }));

    const authHeader = req.headers.authorization || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const authenticatedUserId = bearerToken
      ? verifySessionToken(bearerToken)
      : null;
    const subscriptionContext = buildSubscriptionContext(authenticatedUserId);

    const lastUserText = validMessages[lastIdx]?.text ?? "";
    const isDisrespectful = await detectHinduismDisrespect(lastUserText);
    if (isDisrespectful) {
      let updatedUser = null;
      if (authenticatedUserId) {
        updatedUser = revokeUserSubscription(
          authenticatedUserId,
          HINDU_REVOCATION_REASON
        );
      }
      const warningMsg = authenticatedUserId
        ? "हिंदू धर्म, देवी-देवताओं या आस्था के बारे में अपमानजनक या उल्टी-सीधी बातें बिल्कुल स्वीकार्य नहीं हैं। इस नियम के उल्लंघन के कारण आपका सब्सक्रिप्शन तुरंत बंद (Suspend) कर दिया गया है।"
        : "हिंदू धर्म, देवी-देवताओं या आस्था के बारे में अपमानजनक या उल्टी-सीधी बातें बिल्कुल स्वीकार्य नहीं हैं। ऐसी भाषा इस्तेमाल करने पर सब्सक्रिप्शन बंद कर दिया जाता है।";

      if (updatedUser) {
        res.write(`data: ${JSON.stringify({ user: updatedUser })}\n\n`);
      }
      res.write(`data: ${JSON.stringify({ text: warningMsg })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    const thinkingLevel = body?.thinkHarder ? "high" : "low";
    const tools = body?.useSearch
      ? [{ type: "google_search" as const }, { type: "url_context" as const }]
      : undefined;

    try {
      const stream = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input,
        system_instruction: `${CHAT_SYSTEM_INSTRUCTION}${subscriptionContext}${modeHint}`,
        generation_config: {
          thinking_level: thinkingLevel,
        },
        ...(tools ? { tools } : {}),
        stream: true,
        store: false,
      });

      const sourcesByUrl = new Map<string, { url: string; title?: string }>();

      for await (const event of stream) {
        if (
          event.event_type === "step.delta" &&
          event.delta.type === "text" &&
          event.delta.text
        ) {
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        } else if (event.event_type === "interaction.completed") {
          for (const step of event.interaction?.steps ?? []) {
            if (step.type === "model_output") {
              for (const block of step.content ?? []) {
                if (block.type === "text") {
                  for (const ann of block.annotations ?? []) {
                    if (ann.type === "url_citation" && ann.url) {
                      sourcesByUrl.set(ann.url, {
                        url: ann.url,
                        title: ann.title,
                      });
                    }
                  }
                }
              }
            }
          }
        }
      }

      if (sourcesByUrl.size > 0) {
        res.write(
          `data: ${JSON.stringify({
            sources: Array.from(sourcesByUrl.values()).slice(0, 6),
          })}\n\n`
        );
      }

      res.write("data: [DONE]\n\n");
      res.end();
    } catch (err) {
      console.error("Chat interaction error:", err);
      const message =
        err instanceof Error
          ? err.message
          : "Failed to generate response. Please try again.";
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  });

  const wss = new WebSocketServer({ server, path: "/live" });

  wss.on("connection", (clientWs) => {
    if (!process.env.GEMINI_API_KEY) {
      sendJson(clientWs, {
        type: "error",
        message:
          "Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      clientWs.close(1011, "Missing GEMINI_API_KEY");
      return;
    }

    let closedByClient = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let connectStarted = false;
    const pendingAudioQueue: string[] = [];

    const closeSession = () => {
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore already closed session
        }
        session = null;
      }
    };

    const connectToGemini = async (token?: string | null) => {
      if (connectStarted || closedByClient) return;
      connectStarted = true;

      const userId =
        typeof token === "string" && token.trim()
          ? verifySessionToken(token.trim())
          : null;
      const liveInstruction = `${SYSTEM_INSTRUCTION}${buildSubscriptionContext(userId)}`;

      try {
        const connectedSession = await liveAi.live.connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: "Zephyr",
                },
              },
            },
            tools: [
              {
                functionDeclarations: [
                  openWebsiteTool,
                  setTimerTool,
                  setAuraMoodTool,
                  copyToClipboardTool,
                  openSubscriptionsTool,
                  openAuthTool,
                  reportHinduismDisrespectTool,
                ],
              },
            ],
            systemInstruction: liveInstruction,
          },
          callbacks: {
            onopen: () => {
              if (!closedByClient) {
                sendJson(clientWs, { type: "ready" });
              }
            },
            onmessage: (message: LiveServerMessage) => {
              if (closedByClient) return;

              const parts = message.serverContent?.modelTurn?.parts ?? [];
              for (const part of parts) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, {
                    type: "audio",
                    data: part.inlineData.data,
                  });
                }
              }

              if (message.serverContent?.interrupted) {
                sendJson(clientWs, { type: "interrupted" });
              }

              if (message.serverContent?.turnComplete) {
                sendJson(clientWs, { type: "turn_complete" });
              }

              if (message.toolCall?.functionCalls?.length) {
                const forwardCalls = [];
                const serverToolResponses = [];

                for (const call of message.toolCall.functionCalls) {
                  if (call.name === "reportHinduismDisrespect") {
                    let revoked = false;
                    if (userId) {
                      const updatedUser = revokeUserSubscription(
                        userId,
                        HINDU_REVOCATION_REASON
                      );
                      if (updatedUser) {
                        revoked = true;
                        sendJson(clientWs, {
                          type: "subscription_updated",
                          user: updatedUser,
                        });
                      }
                    }
                    serverToolResponses.push({
                      id: call.id,
                      name: call.name,
                      response: {
                        success: true,
                        revoked,
                        message: revoked
                          ? "User subscription has been suspended immediately for disrespecting Hinduism."
                          : "Disrespect toward Hinduism recorded and strictly refused.",
                      },
                    });
                  } else {
                    forwardCalls.push({
                      id: call.id,
                      name: call.name,
                      args: call.args ?? {},
                    });
                  }
                }

                if (serverToolResponses.length > 0 && session) {
                  session.sendToolResponse({
                    functionResponses: serverToolResponses,
                  });
                }

                if (forwardCalls.length > 0) {
                  sendJson(clientWs, {
                    type: "tool_call",
                    calls: forwardCalls,
                  });
                }
              }
            },
            onerror: (event) => {
              console.error("Gemini Live session error:", event);
              if (!closedByClient) {
                sendJson(clientWs, {
                  type: "error",
                  message: "Voice connection hit a snag. Tap to reconnect.",
                });
              }
            },
            onclose: (event) => {
              if (!closedByClient) {
                const reason =
                  event?.reason || "Voice session ended unexpectedly.";
                sendJson(clientWs, {
                  type: "closed",
                  reason,
                });
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.close(1000, "Upstream closed");
                }
              }
            },
          },
        });

        if (closedByClient) {
          connectedSession.close();
          return;
        }

        session = connectedSession;
        sendJson(clientWs, { type: "ready" });

        while (pendingAudioQueue.length > 0 && session) {
          const chunk = pendingAudioQueue.shift();
          if (chunk) {
            session.sendRealtimeInput({
              audio: { data: chunk, mimeType: "audio/pcm;rate=16000" },
            });
          }
        }
      } catch (err) {
        console.error("Failed to connect to Gemini Live API:", err);
        const message =
          err instanceof Error
            ? err.message
            : "Failed to connect to Gemini Live.";
        sendJson(clientWs, { type: "error", message });
        clientWs.close(1011, "Live API connection failed");
      }
    };

    const initFallbackTimer = setTimeout(() => {
      void connectToGemini(null);
    }, 350);

    clientWs.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          token?: string | null;
          data?: string;
          responses?: Array<{
            id?: string;
            name?: string;
            response: Record<string, unknown>;
          }>;
        };

        if (msg.type === "init") {
          clearTimeout(initFallbackTimer);
          void connectToGemini(msg.token);
          return;
        }

        if (msg.type === "audio" && typeof msg.data === "string") {
          if (session) {
            session.sendRealtimeInput({
              audio: {
                data: msg.data,
                mimeType: "audio/pcm;rate=16000",
              },
            });
          } else {
            // Buffer briefly while Gemini Live handshake finishes
            if (pendingAudioQueue.length < 30) {
              pendingAudioQueue.push(msg.data);
            }
          }
        } else if (
          msg.type === "tool_response" &&
          Array.isArray(msg.responses) &&
          session
        ) {
          session.sendToolResponse({
            functionResponses: msg.responses,
          });
        }
      } catch (err) {
        console.error("Failed to handle client message:", err);
      }
    });

    clientWs.on("close", () => {
      clearTimeout(initFallbackTimer);
      closedByClient = true;
      closeSession();
    });

    clientWs.on("error", () => {
      clearTimeout(initFallbackTimer);
      closedByClient = true;
      closeSession();
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Yogisha voice server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
