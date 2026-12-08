/**
 * A WhatsApp number from what was typed: digits only, a leading 0 becomes Indonesia's country code 62.
 * The same rule as `whatsappLink` in the web app, so a number that works there works here.
 */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '').replace(/^0/, '62');
  return digits.length >= 9 && digits.length <= 15 ? digits : null;
}
