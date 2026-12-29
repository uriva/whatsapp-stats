import { init, id, InstaQLEntity } from "@instantdb/react";
import schema, { AppSchema } from "../../instant.schema";
import type { ChatAnalysis, ConversationThread } from "./types";

export const APP_ID = process.env.NEXT_PUBLIC_INSTANT_APP_ID || "f8c4ea32-9cd1-4ba1-a878-5512ec3d062c";

export const db = init({
  appId: APP_ID,
  schema,
  apiURI: process.env.NEXT_PUBLIC_INSTANT_API_URI || "https://api.instantdb.uriv.me",
  websocketURI: process.env.NEXT_PUBLIC_INSTANT_WEBSOCKET_URI || "wss://api.instantdb.uriv.me/runtime/session",
});

export type Snapshot = InstaQLEntity<AppSchema, "snapshots">;
export type Reaction = InstaQLEntity<AppSchema, "reactions">;
export { id };

let guestSessionPromise: Promise<string | null> | null = null;

/**
 * Ensures the user has a persistent InstantDB guest session without minting a
 * new guest identity on every call.
 */
export async function ensureGuestSession(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  try {
    const existing = await db.getAuth();
    if (existing?.id) return existing.id;
  } catch {
    // Fall through to guest sign-in
  }

  if (!guestSessionPromise) {
    guestSessionPromise = (async () => {
      try {
        const current = await db.getAuth();
        if (current?.id) return current.id;
        if (typeof db.auth?.signInAsGuest === 'function') {
          const res = await db.auth.signInAsGuest();
          return res?.user?.id ?? (await db.getAuth())?.id ?? null;
        }
        return null;
      } catch (err) {
        console.debug('Guest session established or failed', err);
        return (await db.getAuth().catch(() => null))?.id ?? null;
      } finally {
        guestSessionPromise = null;
      }
    })();
  }

  return guestSessionPromise;
}

const BASE64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Generate a 192-bit CSPRNG URL-safe share token (32 base64url characters).
 */
export function generateShareCode(): string {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('Secure random number generator is unavailable');
  }
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  let token = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    token +=
      BASE64URL_ALPHABET[(n >>> 18) & 63] +
      BASE64URL_ALPHABET[(n >>> 12) & 63] +
      BASE64URL_ALPHABET[(n >>> 6) & 63] +
      BASE64URL_ALPHABET[n & 63];
  }
  return token;
}

function stripThreadMessages(thread: ConversationThread): ConversationThread {
  return {
    ...thread,
    messages: [],
  };
}

/**
 * Strip raw WhatsApp message transcripts before persisting a snapshot to
 * InstantDB while keeping aggregate analytics and thread timing metadata.
 */
export function sanitizeAnalysisForSnapshot(analysis: ChatAnalysis): ChatAnalysis {
  return {
    ...analysis,
    threads: analysis.threads.map(stripThreadMessages),
    longestConversationThread: analysis.longestConversationThread
      ? stripThreadMessages(analysis.longestConversationThread)
      : null,
  };
}

function rehydrateThread(thread: ConversationThread): ConversationThread {
  return {
    ...thread,
    startTime: new Date(thread.startTime),
    endTime: new Date(thread.endTime),
    messages: (thread.messages || []).map((m) => ({
      ...m,
      timestamp: new Date(m.timestamp),
    })),
  };
}

export function rehydrateAnalysis(dataJson: string): ChatAnalysis {
  const parsed: ChatAnalysis = JSON.parse(dataJson);
  parsed.startDate = new Date(parsed.startDate);
  parsed.endDate = new Date(parsed.endDate);
  parsed.threads = (parsed.threads || []).map(rehydrateThread);
  parsed.longestConversationThread = parsed.longestConversationThread
    ? rehydrateThread(parsed.longestConversationThread)
    : null;
  return parsed;
}
