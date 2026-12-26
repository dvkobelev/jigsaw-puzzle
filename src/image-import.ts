export function isImageFile(file: File) {
  return (
    file.type.startsWith("image/") ||
    (!file.type &&
      /\.(avif|bmp|gif|heic|heif|ico|jpe?g|jfif|png|svg|tiff?|webp)$/i.test(
        file.name,
      ))
  );
}

function extension(type: string) {
  return (
    {
      "image/jpeg": "jpg",
      "image/svg+xml": "svg",
      "image/png": "png",
      "image/webp": "webp",
      "image/avif": "avif",
      "image/gif": "gif",
    }[type] ?? "img"
  );
}

export async function clipboardImages() {
  if (!navigator.clipboard?.read)
    throw new Error("Буфер обмена недоступен. Попробуйте Ctrl+V в галерее.");
  const items = await navigator.clipboard.read();
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find((type) => type.startsWith("image/"));
    if (type) {
      const blob = await item.getType(type);
      files.push(
        new File(
          [blob],
          `Изображение-${Date.now()}-${files.length + 1}.${extension(type)}`,
          { type },
        ),
      );
    }
  }
  if (!files.length) throw new Error("В буфере обмена нет изображений.");
  return files;
}

export async function imageFromUrl(value: string) {
  const url = new URL(value.trim());
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Нужна прямая HTTP(S)-ссылка на изображение.");
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Не удалось загрузить изображение.");
  const blob = await response.blob();
  if (
    blob.type &&
    !blob.type.startsWith("image/") &&
    blob.type !== "application/octet-stream"
  )
    throw new Error("По ссылке нет изображения.");
  let name = url.pathname.split("/").pop() || "";
  try {
    name = decodeURIComponent(name);
  } catch {}
  if (!name || !/\.[a-z0-9]{2,5}$/i.test(name))
    name = `Изображение-${Date.now()}.${extension(blob.type)}`;
  return new File([blob], name, { type: blob.type });
}
