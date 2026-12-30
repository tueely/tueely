// core's public API. Import core only through this file.
export { curlyApostrophes } from "./apostrophes.js";
export { readBusiness, withBusiness } from "./business.js";
export type { BusinessDetails, SocialLink } from "./business.js";
export { defineConfig, resolveSite, unusedKeys } from "./config.js";
export type {
  AdminConfig,
  NavLink,
  ResolvedAdmin,
  ResolvedAdminLink,
  ResolvedMail,
  ResolvedRoute,
  ResolvedSetting,
  ResolvedSite,
  ResolvedSiteInfo,
  SiteConfig,
  SiteInfo,
} from "./config.js";
export { describeContact, formatAddress, mapSearchUrl, phoneHref } from "./contact.js";
export type { Address, ContactInfo, ContactView } from "./contact.js";
export { contentName } from "./content.js";
export type { ContentTable } from "./content.js";
export { ADMIN_PATH, CORE_CONTENT, CORE_STAYS, CORE_VOCABULARY, NOT_FOUND_FILE, SITE_PAGE_FILE, SITE_PAGE_IN_FRAME_FILE, TEST_SITE_ROUTE } from "./core-module.js";
export { toCsv } from "./csv.js";
export { changeSince, percentChange, scaleSteps } from "./dashboard.js";
export type { DashboardChart, DashboardContext, DashboardFigure, DashboardList, DashboardPart, DashboardSource } from "./dashboard.js";
export type { Database, QueryResult, RunResult, Statement } from "./database.js";
export {
  describeHours,
  formatDate,
  formatDates,
  formatDayHours,
  formatDays,
  formatTime,
  formatStarts,
  formatTimes,
  keepTogether,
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
export { greetingName, isEmailAddress, isMailOn, LONGEST_MAIL_TEXT, mailHtml, mailText, MOST_MAIL_ADDRESSES, readMailChoices } from "./mail.js";
export type { MailChoices, MailConfig, MailContent, MailLook, MailRow, ModuleMail } from "./mail.js";
export { contrast, CORNERS, letterIcon, LOGO_STYLES, LOOK_NAMES, LOOKS, lookCss, lookVariables, lookPalette, PAGE_COLOURS, PAGE_TOPS, pageTops, paletteFrom, readLook, siteLogo } from "./look.js";
export type { Corners, Logo, LogoStyle, Look, LookName, PageTops, Palette } from "./look.js";
export { embedHeight, readEmbed, serviceOf, youtubeId } from "./embeds.js";
export type { Embed, EmbedKind } from "./embeds.js";
export { dateFormat, listFormat, nameFormat, numberFormat } from "./formats.js";
export { aloneLink, beginningOf, excerptOf, inlineText, markdownHtml, markdownText, parseMarkdown, readingMinutes, readPhotoLine, safeImage, safeLink, withoutLinks, writePhotoLine } from "./markdown.js";
export type { Block, Inline, PhotoInText } from "./markdown.js";
export { currencyDigits, minorToDecimal } from "./money.js";
export { ADMIN_GROUPS, defineModule, editorId, tablePrefix } from "./module.js";
export type { AdminGroup, AdminNavLink, AdminTab, ListedPage, ModuleAction, ModuleDefinition, ModuleNavLink, ModuleRoute, NavPlace, PageEditor, PageVisit, RouteArea, SettingDefinition, SetupStep } from "./module.js";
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
export { COUNTRIES, countryName, isCountry, listCountries, needsPostalCode, placeName, postalLines, readPostalCode, regionsOf } from "./places.js";
export type { PostalAddress, Region } from "./places.js";
export { definePreset } from "./preset.js";
export type { PresetDefinition } from "./preset.js";
export { isRobot } from "./robots.js";
export { absoluteUrl, businessStructuredData, pageMetaTags, robotsTxt, siteOrigin, sitemapXml, webManifest, xmlText } from "./seo.js";
export type { MetaTag, PageMetaInput, StructuredData } from "./seo.js";
export { checkSetting, parseAmount, readSettingText, settingInput, settingText } from "./settings.js";
export type { SettingCheck, SettingInput, SettingProblem } from "./settings.js";
export { photoSize, photoSizeName } from "./photo-size.js";
export type { PhotoSize } from "./photo-size.js";
export { PICTURE_ADDRESSES, PICTURE_COLOURS, PICTURE_SHAPES, PICTURE_WORDS, pictureWords, printedAddress, readPictureLook, USUAL_PICTURE } from "./picture.js";
export type { PictureAddress, PictureColours, PictureLook, PicturePage, PictureShape, PictureView, PictureWords } from "./picture.js";
export { scanCode } from "./scan-code.js";
export { shareLinks, shareView } from "./share.js";
export type { ShareView, ShareWay } from "./share.js";
export { isRecord, parseJson, readAddress, readRows, readText } from "./rows.js";
export { searchable, slugify } from "./slug.js";
export { featuresOff, readFeatureChoices, type FeatureChoices } from "./switches.js";
export { siteEnv } from "./stage.js";
export type { SiteEnv } from "./stage.js";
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
export { articleFor, manyOf, siteWords } from "./names.js";
export type { Name, Names, WordLayer } from "./names.js";
export type { Translate, Vocabulary } from "./vocabulary.js";
