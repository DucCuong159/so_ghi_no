import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { generateUuid } from '../domain/format';

const RECEIPTS_DIR_NAME = 'receipts';
const MAX_IMAGE_WIDTH = 960;
const JPEG_QUALITY = 0.7;

function getReceiptsDir(): Directory {
  const dir = new Directory(Paths.document, RECEIPTS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

const SAFE_BASENAME_RE = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png)$/i;

function getFileFromRelativePath(relativeFilename: string): File {
  const cleanName = relativeFilename.replace(/^receipts\//, '');
  if (!cleanName || cleanName.includes('..') || !SAFE_BASENAME_RE.test(cleanName)) {
    throw new Error(`Tên tệp ảnh không hợp lệ: ${relativeFilename}`);
  }
  return new File(getReceiptsDir(), cleanName);
}

async function compressAndSaveImage(
  sourceUri: string,
  sourceWidth?: number,
  targetName?: string
): Promise<string> {
  const context = ImageManipulator.manipulate(sourceUri);
  if (typeof sourceWidth !== 'number' || sourceWidth > MAX_IMAGE_WIDTH) {
    context.resize({ width: MAX_IMAGE_WIDTH });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });

  const basename = targetName ?? `${generateUuid()}.jpg`;
  const relativeFilename = `${RECEIPTS_DIR_NAME}/${basename}`;
  const destFile = getFileFromRelativePath(relativeFilename);
  if (destFile.exists) {
    destFile.delete();
  }
  const sourceFile = new File(saved.uri);
  await sourceFile.copy(destFile, { overwrite: true });
  try {
    if (sourceFile.exists) {
      sourceFile.delete();
    }
  } catch {
    // temp cache cleanup is best-effort
  }
  return relativeFilename;
}

export async function pickReceiptImage(
  source: 'camera' | 'library'
): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Cần cấp quyền truy cập Camera để chụp hóa đơn.');
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets[0]) return null;
    return compressAndSaveImage(result.assets[0].uri, result.assets[0].width);
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Cần cấp quyền truy cập Thư viện ảnh để chọn hóa đơn.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsEditing: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  return compressAndSaveImage(result.assets[0].uri, result.assets[0].width);
}

export async function pickReceiptImages(
  source: 'camera' | 'library'
): Promise<string[]> {
  if (source === 'camera') {
    const single = await pickReceiptImage('camera');
    return single ? [single] : [];
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Cần cấp quyền truy cập Thư viện ảnh để chọn hóa đơn.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 0.85,
    allowsEditing: false,
  });
  if (result.canceled || result.assets.length === 0) return [];
  const saved: string[] = [];
  for (const asset of result.assets) {
    saved.push(await compressAndSaveImage(asset.uri, asset.width));
  }
  return saved;
}

export async function pickStaticQrImage(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Cần cấp quyền truy cập Thư viện ảnh để chọn ảnh QR.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  return compressAndSaveImage(
    result.assets[0].uri,
    result.assets[0].width,
    `static-qr-${generateUuid()}.jpg`
  );
}

export function getReceiptUri(relativeFilename: string | null): string | null {
  if (!relativeFilename) return null;
  try {
    const file = getFileFromRelativePath(relativeFilename);
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

export function deleteReceiptFile(relativeFilename: string | null): void {
  if (!relativeFilename) return;
  try {
    const file = getFileFromRelativePath(relativeFilename);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // ignore cleanup failures
  }
}

export async function readImageBase64(relativeFilename: string): Promise<string | null> {
  try {
    const file = getFileFromRelativePath(relativeFilename);
    if (!file.exists) return null;
    return await file.base64();
  } catch {
    return null;
  }
}

export async function writeImageBase64(relativeFilename: string, base64: string): Promise<void> {
  const file = getFileFromRelativePath(relativeFilename);
  if (file.exists) {
    file.delete();
  }
  file.create({ intermediates: true, overwrite: true });
  await file.write(base64, { encoding: 'base64' });
}

export function pruneOrphanImages(referencedFilenames: string[]): void {
  try {
    const keepSet = new Set(
      referencedFilenames.map((f) => f.replace(/^receipts\//, '').replace(/[/\\]/g, ''))
    );
    const dir = getReceiptsDir();
    for (const entry of dir.list()) {
      if (entry instanceof File && !keepSet.has(entry.name)) {
        entry.delete();
      }
    }
  } catch {
    // ignore cleanup failures
  }
}
