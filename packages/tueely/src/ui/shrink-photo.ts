// Makes a photo smaller in the browser before it's uploaded: phones take
// pictures ten times bigger than a page can use.

/** At most this many pixels on the longer side: enough for the widest photo on the site, on a sharp screen. */
const LONGEST = 2000;
/** Photos this small are sent as they are. */
const SMALL = 400_000;

/** The photo as WebP, no more than 2000 pixels on its longer side. The original when the browser can't, or when that's smaller. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  try {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
    if (scale === 1 && file.size <= SMALL) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    // Safari can't write WebP and gives a PNG, which is no smaller: use JPEG there.
    for (const type of ["image/webp", "image/jpeg"]) {
      // A JPEG has no see-through parts: leave a PNG such as a logo as it is.
      if (type === "image/jpeg" && file.type !== "image/jpeg") break;
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.82));
      if (blob?.type === type && blob.size < file.size) return new File([blob], file.name.replace(/\.\w+$/, type === "image/webp" ? ".webp" : ".jpg"), { type });
    }
  } catch {
    // A photo this browser can't read: the server says what's wrong with it.
  }
  return file;
}
