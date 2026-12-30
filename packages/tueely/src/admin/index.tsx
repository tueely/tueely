// import { AdminPage, AdminSection } from "tueely/admin"
// The parts admin pages share, for the package's modules and for a site's own.
export { BarList, ColumnChart, Figures, FigureTile, fullRows, Sparkline } from "./charts.js";
export type { BarListProps, ColumnChartProps } from "./charts.js";
// It began here, and any page can have one now.
export { CopyButton } from "../ui/index.js";
export { AdminDialog, DialogBody, DialogFoot } from "./dialog.js";
export type { AdminDialogProps } from "./dialog.js";
export { EditingLock } from "./editing-lock.js";
export type { EditingLockProps } from "./editing-lock.js";
export { OpenButton, useIsLocked } from "./locked.js";
export type { OpenButtonProps } from "./locked.js";
export { MarkdownEditor } from "./editor.js";
export type { MarkdownEditorProps } from "./editor.js";
export { JsonField } from "./json-field.js";
export type { JsonFieldProps } from "./json-field.js";
export { MoneyInput } from "./money-input.js";
export type { MoneyInputProps } from "./money-input.js";
export { PhotoPicker, stay, uploadPhoto } from "./photo-picker.js";
export type { PhotoPickerProps } from "./photo-picker.js";
export { newRowId, RowsEditor } from "./rows-editor.js";
export type { EditedRow, RowsEditorProps } from "./rows-editor.js";
export { PartOfLink } from "./part-of.js";
export type { PartOfLinkProps } from "./part-of.js";
export { DragHandle, moved, useDragRows } from "./sortable.js";
export { FileField, soundLength, uploadFile } from "./file-field.js";
export type { FileFieldProps, UploadedFile, UploadOptions } from "./file-field.js";
export { InboxLink, InboxRow } from "./inbox.js";
export type { InboxEntry, InboxRowProps, InboxWords } from "./inbox.js";
export {
  ActionButton,
  ActionNotice,
  ADMIN_LAYOUT_ID,
  AdminErrorBoundary,
  AdminPage,
  AdminSection,
  adminTable,
  EditRow,
  EmptyState,
  Facts,
  fillWords,
  FilterTabs,
  MoveButtons,
  PhotoField,
  SaveBar,
  StaffScreen,
  UnsavedGuard,
  useAdminFrame,
  useAdminWords,
  useDrawsLook,
  wordsFor,
  wordsUnder,
} from "./parts.js";
export type { ActionButtonProps, AdminPageProps, AdminSectionProps, EditRowProps, FilterTab, MoveButtonsProps, SaveBarProps, StaffScreenProps } from "./parts.js";
