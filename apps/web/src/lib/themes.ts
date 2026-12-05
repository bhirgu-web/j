export const THEME_CODES = ["traditional", "modern", "hybrid"] as const;

export type ThemeCode = (typeof THEME_CODES)[number];

export const THEME_OPTIONS: ReadonlyArray<{
  code: ThemeCode;
  name: string;
  description: string;
}> = [
  {
    code: "traditional",
    name: "Premium Traditional",
    description: "मंदिर, भगवा, क्रीम और गोल्ड से प्रेरित पारंपरिक रूप।",
  },
  {
    code: "modern",
    name: "Modern Technology",
    description: "साफ, आधुनिक और डिजिटल अनुभव।",
  },
  {
    code: "hybrid",
    name: "Premium + Modern Hybrid",
    description: "भारतीय परंपरा और आधुनिक उपयोगिता का संतुलन।",
  },
];

export function isThemeCode(value: string): value is ThemeCode {
  return THEME_CODES.some((theme) => theme === value);
}
