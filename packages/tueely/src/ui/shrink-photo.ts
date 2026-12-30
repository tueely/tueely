// Makes a photo smaller in the browser before it's uploaded: phones take
// pictures ten times bigger than a page can use.

/** At most this many pixels on the longer side: enough for the widest photo on the site, on a sharp screen. */
const LONGEST = 2000;
/** Photos this small are sent as they are. */
const SMALL = 400_000;

export interface ShrinkOptions {
  /**
   * For a picture people send to each other, such as a flyer: a JPEG a
   * messaging app takes and shows with a link, which it may not do with a
   * WebP or with a big file.
   */
  readonly toSend?: boolean;
}

/** The photo as WebP, no more than 2000 pixels on its longer side. The original when the browser can't, or when that's smaller. */
export async function shrinkPhoto(file: File, { toSend = false }: ShrinkOptions = {}): Promise<File> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  try {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, (toSend ? 1600 : LONGEST) / Math.max(picture.width, picture.height));
    const isReady = toSend ? file.type === "image/jpeg" && file.size <= MOST_TO_SEND : file.size <= SMALL;
    if (scale === 1 && isReady) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const drawing = canvas.getContext("2d");
    if (toSend && drawing) {
      // What's see-through would come out black.
      drawing.fillStyle = "#fff";
      drawing.fillRect(0, 0, canvas.width, canvas.height);
    }
    drawing?.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    const as = async (type: string, quality: number) => {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
      return blob?.type === type ? blob : null;
    };
    const named = (blob: Blob) => new File([blob], file.name.replace(/\.\w+$/, "") + (blob.type === "image/webp" ? ".webp" : ".jpg"), { type: blob.type });
    if (toSend) {
      for (const quality of [0.88, 0.8, 0.7, 0.55]) {
        const blob = await as("image/jpeg", quality);
        if (blob && (blob.size <= MOST_TO_SEND || quality < 0.6)) return named(blob);
      }
      return file;
    }
    // Safari can't write WebP and gives a PNG, which is no smaller: use JPEG there.
    for (const type of ["image/webp", "image/jpeg"]) {
      // A JPEG has no see-through parts: leave a PNG such as a logo as it is.
      if (type === "image/jpeg" && file.type !== "image/jpeg") break;
      const blob = await as(type, 0.82);
      if (blob && blob.size < file.size) return named(blob);
    }
  } catch {
    // A photo this browser can't read: the server says what's wrong with it.
  }
  return file;
}

/** Bigger than this, some apps leave the picture out of a link's preview. */
const MOST_TO_SEND = 550_000;
