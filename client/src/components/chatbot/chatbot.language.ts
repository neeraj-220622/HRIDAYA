import type { SpeechLanguage } from './chatbot.types';

export interface DetectedChatLanguage {
  language: SpeechLanguage | null;
  confidence: number;
  mixed: boolean;
  ambiguous: boolean;
}

const teLatin =
  /\b(naku|naaku|na|naa|kavali|kaavali|ivvandi|ivvu|cheppandi|cheppu|ekkada|ela|undhi|undi|annam|biyyam|chesi|cheyyi|cheyandi|chey|meeru|andi|chesukovali|teesukellu|teeskellu|tisukellu|teesukuni|vellu|vellandi|chupinchu|chupettu|chudu|marchu|maarchu|marpu|teruvu|teravandi|pettu|daggara|daggarlo|samsthalu|samstha|viralam|viraalam|viralaalu|sahayam|baguga|andamga|rayu|rayandi|kejilu|kejila|pampu|ki|lo|ga|gaa)\b/i;

const hiLatin =
  /\b(mujhe|chahiye|kripya|kaise|kahan|hai|dena|batao|madad|dhanyavaad|namaste|dikhao|kholo|le\s+chalo|badlo|likho|kar\s+do|karo|samuday)\b/i;

export function detectMessageLanguage(
  text: string,
  preferred?: SpeechLanguage
): DetectedChatLanguage {
  const te = (text.match(/[\u0C00-\u0C7F]/g) ?? []).length;
  const hi = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (te && hi) {
    return {
      language: preferred ?? null,
      confidence: 0.35,
      mixed: true,
      ambiguous: true,
    };
  }
  if (te) {
    return {
      language: 'te-IN',
      confidence: 0.92,
      mixed: latin > 0,
      ambiguous: false,
    };
  }
  if (hi) {
    return {
      language: 'hi-IN',
      confidence: 0.92,
      mixed: latin > 0,
      ambiguous: false,
    };
  }
  if (teLatin.test(text)) {
    return {
      language: 'te-IN',
      confidence: 0.82,
      mixed: true,
      ambiguous: false,
    };
  }
  if (hiLatin.test(text)) {
    return {
      language: 'hi-IN',
      confidence: 0.82,
      mixed: true,
      ambiguous: false,
    };
  }

  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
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
  if (
    !words.length ||
    (words.length < 3 && words.every((word) => neutral.has(word)))
  ) {
    return {
      language: preferred ?? null,
      confidence: 0.32,
      mixed: false,
      ambiguous: true,
    };
  }
  return {
    language: 'en-IN',
    confidence: 0.78,
    mixed: false,
    ambiguous: false,
  };
}

export function speechLanguageToCode(
  language: SpeechLanguage
): 'en' | 'te' | 'hi' {
  return language.slice(0, 2) as 'en' | 'te' | 'hi';
}

export function detectExplicitLanguageSwitch(
  text: string
): SpeechLanguage | null {
  const value = text.toLowerCase();
  if (
    /(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(telugu|తెలుగు|तेलुगु)|తెలుగులో\s+(మాట్లాడు|చెప్పు)|telugu\s+lo\s+(cheppu|matladu)/i.test(
      value
    )
  ) {
    return 'te-IN';
  }
  if (
    /(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(hindi|हिंदी|हिन्दी)|हिंदी\s+में\s+(बोलो|बताओ)/i.test(
      value
    )
  ) {
    return 'hi-IN';
  }
  if (
    /(switch|change|speak|reply)(\s+language)?\s+(to\s+)?(english|अंग्रेज़ी|ఇంగ్లీష్)/i.test(
      value
    )
  ) {
    return 'en-IN';
  }
  return null;
}
