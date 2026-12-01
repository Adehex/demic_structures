const maxPhotoSide = 1600;
const smallPhotoBytes = 300 * 1024;

export async function preparePhoto(file: File): Promise<File> {
  if (file.type === 'image/gif' || file.type === 'image/avif') return file;

  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, maxPhotoSide / longestSide);
    const supported = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    if (supported && scale === 1 && file.size <= smallPhotoBytes) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create an image preview.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const format = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, 0.8));
    if (!blob) throw new Error('Could not encode the image.');
    if (supported && scale === 1 && file.size <= blob.size) return file;
    return new File([blob], file.name, { type: blob.type });
  } catch {
    throw new Error(`Could not open or resize “${file.name}”. Try a JPEG, PNG, or WebP file.`);
  } finally {
    URL.revokeObjectURL(source);
  }
}
