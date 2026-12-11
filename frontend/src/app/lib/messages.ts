import { DEFAULT_LOCALE, type Locale } from "./locales";

export type Messages = Record<string, Record<string, unknown>>;

const read = async (locale: Locale): Promise<Messages> =>
  (await import(`../../../messages/${locale}.json`)).default;

/**
 * A locale's messages with English underneath, merged per namespace, so pages never render raw
 * keys like "AgentDashboard.title" for a partly translated locale.
 */
export async function loadMessages(locale: Locale): Promise<Messages> {
  const en = await read(DEFAULT_LOCALE);
  if (locale === DEFAULT_LOCALE) return en;
  const local = await read(locale);
  return Object.fromEntries(Object.keys(en).map((ns) => [ns, { ...en[ns], ...(local[ns] ?? {}) }]));
}
