// core's public API. Import core only through this file.
export { readBusiness, withBusiness } from "./business.js";
export type { BusinessDetails, SocialLink } from "./business.js";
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
export { ADMIN_PATH, CORE_VOCABULARY, NOT_FOUND_FILE, SITE_PAGE_FILE, SITE_PAGE_IN_FRAME_FILE } from "./core-module.js";
export { toCsv } from "./csv.js";
export { changeSince, percentChange, scaleSteps } from "./dashboard.js";
export type { DashboardChart, DashboardContext, DashboardFigure, DashboardList, DashboardPart, DashboardSource } from "./dashboard.js";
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
export type { IconName } from "./icon-names.js";
export { contrast, CORNERS, letterIcon, LOOK_NAMES, LOOKS, lookCss, lookVariables, lookPalette, paletteFrom, readLook } from "./look.js";
export type { Corners, Look, LookName, Palette } from "./look.js";
export { excerptOf, markdownHtml, markdownText, parseMarkdown, readingMinutes, safeImage, safeLink, withoutLinks } from "./markdown.js";
export type { Block, Inline } from "./markdown.js";
export { currencyDigits, minorToDecimal } from "./money.js";
export { ADMIN_GROUPS, defineModule, tablePrefix } from "./module.js";
export type { AdminGroup, AdminNavLink, ListedPage, ModuleAction, ModuleDefinition, ModuleNavLink, ModuleRoute, NavPlace, PageVisit, RouteArea, SettingDefinition, SetupStep } from "./module.js";
export {
  ADJUSTABLE_ROLES,
  canManageRole,
  checkRolePermissions,
  defaultRolePermissions,
  isStaffRole,
  permissionsFor,
  STAFF_ROLES,
  storedRole,
} from "./permissions.js";
export type { AdjustableRole, PermissionDefinition, RolePermissions, StaffRole } from "./permissions.js";
export { formatPhone, localeRegion, normalizePhone, whatsappHref } from "./phone.js";
export { definePreset } from "./preset.js";
export type { PresetDefinition } from "./preset.js";
export { isRobot } from "./robots.js";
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
