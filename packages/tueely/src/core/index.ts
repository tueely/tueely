// core's public API. Import core only through this file.
export { defineConfig, resolveSite, SIGN_IN_METHODS } from "./config.js";
export type {
  AdminConfig,
  NavLink,
  ResolvedAdmin,
  ResolvedAdminLink,
  ResolvedRoute,
  ResolvedSetting,
  ResolvedSite,
  ResolvedSiteInfo,
  SignInMethod,
  SiteConfig,
  SiteInfo,
} from "./config.js";
export { describeContact, formatAddress, mapSearchUrl, phoneHref } from "./contact.js";
export type { Address, ContactInfo, ContactView } from "./contact.js";
export { ADMIN_PATH } from "./core-module.js";
export { toCsv } from "./csv.js";
export type { Database, QueryResult, RunResult, Statement } from "./database.js";
export {
  describeHours,
  formatDate,
  formatDayHours,
  formatTime,
  openingSpans,
  openStateAt,
  parseDayHours,
  parseOpeningHours,
  weekdayName,
  weekdayOf,
  WEEKDAYS,
} from "./hours.js";
export type {
  DayView,
  HoursChange,
  HoursStatus,
  HoursView,
  OpeningHours,
  OpeningSpan,
  OpenState,
  SpecialDay,
  TimeRange,
  Weekday,
  WeeklyHours,
} from "./hours.js";
export { currencyDigits, minorToDecimal } from "./money.js";
export { defineModule, tablePrefix } from "./module.js";
export type { AdminNavLink, ModuleDefinition, ModuleNavLink, ModuleRoute, RouteArea, SettingDefinition } from "./module.js";
export {
  ADJUSTABLE_ROLES,
  canManageRole,
  checkRolePermissions,
  defaultRolePermissions,
  isStaffRole,
  permissionsFor,
  STAFF_ROLES,
} from "./permissions.js";
export type { AdjustableRole, PermissionDefinition, RolePermissions, StaffRole } from "./permissions.js";
export { formatPhone, localeRegion, normalizePhone, whatsappHref } from "./phone.js";
export { definePreset } from "./preset.js";
export type { PresetDefinition } from "./preset.js";
export { absoluteUrl, businessStructuredData, pageMetaTags, robotsTxt, siteOrigin, sitemapXml, webManifest } from "./seo.js";
export type { MetaTag, PageMetaInput, StructuredData } from "./seo.js";
export { checkSetting, parseAmount, readSettingText, settingInput, settingText } from "./settings.js";
export type { SettingCheck, SettingInput, SettingProblem } from "./settings.js";
export { slugify } from "./slug.js";
export {
  addDays,
  clockTime,
  daysBetween,
  isLocalDate,
  localDate,
  localMinutes,
  offsetMinutes,
  parseClockTime,
  weekdayIndex,
  zonedTime,
} from "./time.js";
export { createTranslator, mergeVocabulary } from "./vocabulary.js";
export type { Translate, Vocabulary } from "./vocabulary.js";
