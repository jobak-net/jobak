/**
 * Which country a member's job is in, as far as its location says.
 *
 * A search names one country, but some sites (YC, Wellfound…) answer with
 * jobs anywhere. So a job takes the search's country only when its location
 * names that country (in English or Arabic) or one of its main cities;
 * otherwise none, and it isn't shown to that country's members as local.
 */

/** Main cities of the onboarding's markets, as job sites write them. */
const CITIES: Record<string, readonly string[]> = {
    AE: ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Al Ain", "Ras Al Khaimah", "Fujairah", "UAE", "دبي", "أبوظبي", "الشارقة"],
    BH: ["Manama", "المنامة"],
    DZ: ["Algiers", "Oran", "Constantine", "الجزائر"],
    EG: [
        "Cairo", "New Cairo", "Giza", "Alexandria", "6th of October", "October City", "Sheikh Zayed", "Smart Village",
        "Mansoura", "Tanta", "Ismailia", "Port Said", "Suez", "Luxor", "Aswan", "Zagazig", "Heliopolis", "Maadi",
        "Nasr City", "القاهرة", "الجيزة", "الإسكندرية",
    ],
    IQ: ["Baghdad", "Erbil", "Basra", "بغداد"],
    JO: ["Amman", "Irbid", "Zarqa", "عمان"],
    KW: ["Kuwait City", "الكويت"],
    LB: ["Beirut", "بيروت"],
    LY: ["Tripoli", "Benghazi", "طرابلس"],
    MA: ["Casablanca", "Rabat", "Marrakech", "Tangier", "Fes", "الدار البيضاء", "الرباط"],
    OM: ["Muscat", "مسقط"],
    PS: ["Ramallah", "Gaza", "Nablus", "رام الله"],
    QA: ["Doha", "الدوحة"],
    SA: ["Riyadh", "Jeddah", "Dammam", "Khobar", "Al Khobar", "Mecca", "Makkah", "Medina", "KSA", "الرياض", "جدة", "الدمام"],
    SD: ["Khartoum", "الخرطوم"],
    SY: ["Damascus", "Aleppo", "دمشق"],
    TN: ["Tunis", "Sfax", "Sousse", "تونس"],
    YE: ["Sanaa", "Aden", "صنعاء"],
};

const displayNames = new Map<string, Intl.DisplayNames | null>();

function countryName(code: string, locale: "en" | "ar"): string | null {
    if (!displayNames.has(locale)) {
        try {
            displayNames.set(locale, new Intl.DisplayNames(locale, { type: "region" }));
        } catch {
            displayNames.set(locale, null);
        }
    }
    const name = displayNames.get(locale)?.of(code);
    return name && name !== code ? name : null;
}

/** `needle` in `haystack` as whole words (letters in any script), case ignored. */
function containsWords(haystack: string, needle: string): boolean {
    const escaped = needle.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "u").test(haystack.toLowerCase());
}

export function countryFromLocation(location: string | null, code: string): string | null {
    if (!location?.trim()) return null;
    const names = [countryName(code, "en"), countryName(code, "ar"), ...(CITIES[code] ?? [])];
    return names.some((name) => name !== null && containsWords(location, name)) ? code : null;
}
