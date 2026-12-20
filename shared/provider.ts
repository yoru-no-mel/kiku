export function rj(id: number) {
  return 'RJ' + String(id).padStart(id >= 1_000_000 ? 8 : 6, '0')
}

const dlsiteLocales: Record<string, string> = {
  en: 'en_US', ja: 'ja_JP', 'zh-cn': 'zh_CN', 'zh-tw': 'zh_TW', ko: 'ko_KR',
  fr: 'fr_FR', de: 'de_DE', es: 'es_ES', it: 'it_IT', 'pt-br': 'pt_BR',
  vi: 'vi_VN', th: 'th_TH', id: 'id_ID', ar: 'ar_AE', sv: 'sv_SE',
}

export function dlsiteLocale(language: string) {
  return dlsiteLocales[language] ?? dlsiteLocales.en
}
