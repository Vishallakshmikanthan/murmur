import bn from "./packs/bn.json";
import en from "./packs/en.json";
import gu from "./packs/gu.json";
import hi from "./packs/hi.json";
import kn from "./packs/kn.json";
import ml from "./packs/ml.json";
import mr from "./packs/mr.json";
import pa from "./packs/pa.json";
import ta from "./packs/ta.json";
import te from "./packs/te.json";
import ur from "./packs/ur.json";

import type { LanguagePack } from "./types";

export const LANGUAGE_PACKS: LanguagePack[] = [en, hi, ta, te, kn, ml, bn, mr, gu, pa, ur];
export const ENGLISH_PACK: LanguagePack = en;

export function getLanguagePack(code: string): LanguagePack {
  return LANGUAGE_PACKS.find((pack) => pack.code === code) ?? ENGLISH_PACK;
}