/**
 * The photos in a text, for the boxes under the editor: what each shows and
 * says, and whether it sits beside the one before. Each function gives the
 * whole text back with one thing changed, so nobody has to type the marks.
 */
import { readPhotoLine, writePhotoLine, type PhotoInText } from "../core/index.js";

export interface PhotoLine extends PhotoInText {
  /** Which line of the text it is. */
  readonly line: number;
  /** Right under another photo, so the site shows them side by side. */
  readonly isBeside: boolean;
  /** Another photo is the last thing before it. */
  readonly canBeBeside: boolean;
}

export function photoLines(text: string): PhotoLine[] {
  const found: PhotoLine[] = [];
  let isCode = false;
  /** The last line that isn't empty. */
  let last: { readonly line: number; readonly isPhoto: boolean } | null = null;
  text.split("\n").forEach((content, line) => {
    if (content.trim() === "") return;
    if (/^ {0,3}(```|~~~)/.test(content)) isCode = !isCode;
    const photo = isCode ? null : readPhotoLine(content);
    if (photo) found.push({ ...photo, line, isBeside: last?.isPhoto === true && last.line === line - 1, canBeBeside: last?.isPhoto === true });
    last = { line, isPhoto: photo !== null };
  });
  return found;
}

/** With other words for the photo on that line. */
export function changePhoto(text: string, line: number, photo: PhotoInText): string {
  const lines = text.split("\n");
  lines[line] = `${/^ */.exec(lines[line] ?? "")![0]}${writePhotoLine(photo)}`;
  return lines.join("\n");
}

/** Without the photo on that line, or the gap it leaves. */
export function removePhoto(text: string, line: number): string {
  const lines = text.split("\n");
  const isEmpty = (at: number) => (lines[at] ?? "").trim() === "";
  lines.splice(line, isEmpty(line - 1) && isEmpty(line + 1) ? 2 : 1);
  return lines.join("\n");
}

/** With the photo on that line beside the one above it, or on its own. */
export function placePhoto(text: string, line: number, beside: boolean): string {
  const lines = text.split("\n");
  let above = line;
  while (above > 0 && lines[above - 1]!.trim() === "") above--;
  lines.splice(above, line - above, ...(beside ? [] : [""]));
  return lines.join("\n");
}

/** Lines for new photos, to go in at a place in the text. Several chosen at once sit side by side. */
export function newPhotoLines(text: string, at: number, addresses: readonly string[]): string {
  const before = text.slice(0, at);
  const gap = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  return `${gap}${addresses.map((src) => writePhotoLine({ src, alt: "", caption: "" })).join("\n")}\n\n`;
}
