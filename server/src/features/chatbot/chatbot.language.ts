import { z } from 'zod';

export const CHAT_LANGUAGES = ['en', 'te', 'hi'] as const;
export const chatbotLanguageSchema = z.enum(CHAT_LANGUAGES);
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

export interface LanguageDetection {
  language: ChatLanguage | null;
  confidence: number;
  mixed: boolean;
  ambiguous: boolean;
}

const TELUGU_LATIN_MARKERS =
  /\b(naku|naaku|na|naa|kavali|kaavali|ivvandi|ivvu|cheppandi|cheppu|ekkada|ela|undhi|undi|annam|biyyam|chesi|cheyyi|cheyandi|chey|meeru|andi|chesukovali|teesukellu|teeskellu|tisukellu|teesukuni|vellu|vellandi|chupinchu|chupettu|chudu|marchu|maarchu|marpu|teruvu|teravandi|pettu|daggara|daggarlo|samsthalu|samstha|viralam|viraalam|viralaalu|sahayam|baguga|andamga|rayu|rayandi|kejilu|kejila|pampu|ki|lo|ga|gaa)\b/i;

const HINDI_LATIN_MARKERS =
  /\b(mujhe|chahiye|kripya|kaise|kahan|hai|dena|batao|madad|dhanyavaad|namaste|dikhao|kholo|le\s+chalo|badlo|likho|kar\s+do|karo|samuday)\b/i;

const TELUGU_STRONG_VERBS =
  /\b(teesukellu|teeskellu|tisukellu|chupinchu|chupettu|marchu|maarchu|cheyyi|cheyandi|teruvu|teravandi|kavali|kaavali|baguga|rayu|pampu)\b/i;

const HINDI_STRONG_VERBS = /\b(dikhao|kholo|batao|chahiye|badlo|likho)\b/i;

export function detectChatLanguage(
  input: string,
  preferred?: ChatLanguage
): LanguageDetection {
  const teluguScript = (input.match(/[\u0C00-\u0C7F]/g) ?? []).length;
  const hindiScript = (input.match(/[\u0900-\u097F]/g) ?? []).length;
  const latin = (input.match(/[A-Za-z]/g) ?? []).length;
  const nonSpace = (input.match(/\S/g) ?? []).length || 1;
  const teLatin = TELUGU_LATIN_MARKERS.test(input);
  const hiLatin = HINDI_LATIN_MARKERS.test(input);

  if (teluguScript && hindiScript) {
    return {
      language: preferred ?? null,
      confidence: 0.35,
      mixed: true,
      ambiguous: true,
    };
  }
  if (teluguScript) {
    return {
      language: 'te',
      confidence: Math.min(0.99, 0.72 + teluguScript / nonSpace),
      mixed: latin > 0,
      ambiguous: false,
    };
  }
  if (hindiScript) {
    return {
      language: 'hi',
      confidence: Math.min(0.99, 0.72 + hindiScript / nonSpace),
      mixed: latin > 0,
      ambiguous: false,
    };
  }
  if (teLatin && hiLatin) {
    if (TELUGU_STRONG_VERBS.test(input) && !HINDI_STRONG_VERBS.test(input)) {
      return { language: 'te', confidence: 0.78, mixed: true, ambiguous: false };
    }
    if (HINDI_STRONG_VERBS.test(input) && !TELUGU_STRONG_VERBS.test(input)) {
      return { language: 'hi', confidence: 0.78, mixed: true, ambiguous: false };
    }
    return {
      language: preferred ?? null,
      confidence: 0.4,
      mixed: true,
      ambiguous: true,
    };
  }
  if (teLatin) {
    return { language: 'te', confidence: 0.82, mixed: true, ambiguous: false };
  }
  if (hiLatin) {
    return { language: 'hi', confidence: 0.82, mixed: true, ambiguous: false };
  }

  const words = input.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length === 0) {
    return {
      language: preferred ?? null,
      confidence: 0.25,
      mixed: false,
      ambiguous: true,
    };
  }
  const neutral = new Set([
    'ok',
    'okay',
    'yes',
    'no',
    'hi',
    'hello',
    'thanks',
    'next',
    'back',
    'help',
    'cancel',
    'repeat',
  ]);
  if (words.length < 3 && words.every((word) => neutral.has(word))) {
    return {
      language: preferred ?? null,
      confidence: 0.32,
      mixed: false,
      ambiguous: true,
    };
  }
  return {
    language: 'en',
    confidence: Math.min(0.92, 0.6 + words.length * 0.05),
    mixed: false,
    ambiguous: false,
  };
}

export function languageName(language: ChatLanguage): string {
  return language === 'te' ? 'Telugu' : language === 'hi' ? 'Hindi' : 'English';
}

export function detectExplicitLanguageSwitch(input: string): ChatLanguage | null {
  if (
    /(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(telugu|తెలుగు|तेलुगु)|తెలుగులో\s+(మాట్లాడు|చెప్పు)|telugu\s+lo\s+(cheppu|matladu)/i.test(
      input
    )
  ) {
    return 'te';
  }
  if (
    /(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(hindi|हिंदी|हिन्दी)|हिंदी\s+में\s+(बोलो|बताओ)/i.test(
      input
    )
  ) {
    return 'hi';
  }
  if (
    /(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(english|अंग्रेज़ी|ఇంగ్లీష్)/i.test(
      input
    )
  ) {
    return 'en';
  }
  return null;
}
