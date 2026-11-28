// Data poptávky z kontaktního formuláře (contact-modal/brief.tsx) tak, jak
// je dostane API (/api/contact) a oba e-maily. Odpovědi nesou popisek
// otázky, aby server otázky nemusel znát.

export type ContactAnswer = {
  key: string;
  label: string;
  values: string[];
};

export type ContactPayload = {
  name: string;
  phone: string;
  email: string;
  /** Telefon a e-mail pohromadě pro zobrazení („+420 … · jana@…"). */
  contact: string;
  /** „Zavolejte mi" / „Napište e-mail" / „Zpráva na WhatsApp". */
  channel: string;
  note: string;
  answers: ContactAnswer[];
  /** Jazyk stránky, ze které poptávka přišla — potvrzení klientovi v něm. */
  lang?: "cs" | "en";
};

export type ChannelKind = "call" | "email" | "whatsapp";

/**
 * Druh kanálu z popisku volby. Popisky jsou ze Studia a přeložené
 * („Zavolejte mi" / „Call me"), proto podle slov, ne podle celého znění.
 */
export const channelKind = (channel: string): ChannelKind =>
  /whats/i.test(channel) ? "whatsapp" : /mail/i.test(channel) ? "email" : "call";

/** Vypadá kontakt jako e-mail? Pak dostane potvrzení a jde na něj odpovědět. */
export const emailOf = (contact: string): string | null => {
  const v = contact.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : null;
};

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "";
