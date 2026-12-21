/**
 * Phone numbers customers type. Orders and bookings keep a number staff can
 * call, so it's checked when it's typed and stored in one form: "+14165550199"
 * where the country is known, else the digits as written. The country comes
 * from the site's locale ("en-CA" is Canada).
 */

/** The country part of a locale: "en-CA" gives "CA", "sw-KE" gives "KE". Empty when the locale names none. */
export function localeRegion(locale: string): string {
  try {
    return new Intl.Locale(locale).maximize().region ?? "";
  } catch {
    return "";
  }
}

// Countries whose numbers the package checks closely: the country code and
// how many digits follow it. Anything else gets a looser check.
const PLANS: Readonly<Record<string, { readonly code: string; readonly digits: number; readonly trunk: string }>> = {
  CA: { code: "1", digits: 10, trunk: "1" },
  US: { code: "1", digits: 10, trunk: "1" },
  KE: { code: "254", digits: 9, trunk: "0" },
  GB: { code: "44", digits: 10, trunk: "0" },
  IN: { code: "91", digits: 10, trunk: "0" },
  AU: { code: "61", digits: 9, trunk: "0" },
};

/**
 * The number in one form, or null when it can't be a phone number. In a
 * country the package knows, "(416) 555-0199" and "416.555.0199" both give
 * "+14165550199". A number starting with + or 00 is kept as international.
 */
export function normalizePhone(text: string, region: string): string | null {
  const trimmed = text.trim();
  if (!/^[+\d\s().\-/]+$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, "");
  const international = trimmed.startsWith("+") || digits.startsWith("00");
  if (digits.startsWith("00")) digits = digits.slice(2);
  const plan = PLANS[region];

  if (international) {
    if (digits.length < 8 || digits.length > 15) return null;
    if (plan && digits.startsWith(plan.code) && !validNational(digits.slice(plan.code.length), region)) return null;
    return `+${digits}`;
  }
  if (!plan) return digits.length >= 6 && digits.length <= 15 ? digits : null;
  // A national number, with or without its leading trunk digit: 0712…, or 1 416… in North America.
  if (digits.length === plan.digits + plan.trunk.length && digits.startsWith(plan.trunk)) digits = digits.slice(plan.trunk.length);
  else if (digits.length === plan.digits + plan.code.length && digits.startsWith(plan.code)) digits = digits.slice(plan.code.length);
  return validNational(digits, region) ? `+${plan.code}${digits}` : null;
}

/** For people: "+14165550199" gives "(416) 555-0199" in Canada, "+254712123456" gives "0712 123 456" in Kenya. */
export function formatPhone(phone: string, region: string): string {
  const plan = PLANS[region];
  if (!plan || !phone.startsWith(`+${plan.code}`)) return phone;
  const national = phone.slice(plan.code.length + 1);
  if (national.length !== plan.digits) return phone;
  if (plan.code === "1") return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
  if (region === "KE") return `0${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`;
  return `${plan.trunk}${national}`;
}

/** A WhatsApp chat link, for numbers in international form. null otherwise. */
export function whatsappHref(phone: string): string | null {
  return /^\+\d{8,15}$/.test(phone) ? `https://wa.me/${phone.slice(1)}` : null;
}

function validNational(digits: string, region: string): boolean {
  const plan = PLANS[region];
  if (!plan || digits.length !== plan.digits || !/^\d+$/.test(digits)) return false;
  // North American area codes and exchanges don't start with 0 or 1.
  if (plan.code === "1") return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits);
  // Kenyan mobiles start with 7 or 1, landlines with 2 to 6.
  if (region === "KE") return /^[1-7]/.test(digits);
  return !digits.startsWith("0");
}
