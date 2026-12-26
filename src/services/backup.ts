import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { DebtRepository } from '../db/repository';
import { parseAndValidateBackup } from '../domain/backupSchema';
import { parsePhotoFilenames } from '../domain/format';
import type { BackupBundle } from '../domain/types';
import { pruneOrphanImages, readImageBase64, writeImageBase64 } from './images';

// shortcut: base64 JSON bundle fits up to ~100 compressed receipts (~5-10 MB); upgrade to streaming ZIP if shop stores >200 photos.

function buildBackupFilename(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `soghino-backup-${y}${m}${d}-${hh}${mm}.json`;
}

export async function exportBackupFile(
  repo: DebtRepository
): Promise<{ filename: string; customerCount: number; transactionCount: number; imageCount: number }> {
  const exported = await repo.exportBackupData();
  const images: Record<string, string> = {};

  for (const filename of exported.referencedImages) {
    const base64 = await readImageBase64(filename);
    if (base64) {
      images[filename] = base64;
    }
  }

  const bundle: BackupBundle = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: exported.settings,
    customers: exported.customers,
    transactions: exported.transactions,
    images,
  };

  const filename = buildBackupFilename();
  const outFile = new File(Paths.cache, filename);
  if (outFile.exists) {
    outFile.delete();
  }
  outFile.create({ intermediates: true, overwrite: true });
  await outFile.write(JSON.stringify(bundle));

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(outFile.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Lưu bản sao lưu (Google Drive / Máy)',
    });
  }

  return {
    filename,
    customerCount: bundle.customers.length,
    transactionCount: bundle.transactions.length,
    imageCount: Object.keys(images).length,
  };
}

export async function pickAndParseBackupFile(): Promise<BackupBundle | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  const picked = new File(result.assets[0].uri);
  const rawText = await picked.text();
  return parseAndValidateBackup(rawText);
}

export async function applyBackupRestore(
  repo: DebtRepository,
  bundle: BackupBundle,
  mode: 'overwrite' | 'merge'
): Promise<void> {
  const referenced = new Set<string>();
  for (const tx of bundle.transactions) {
    for (const photo of parsePhotoFilenames(tx.photoFilename)) {
      referenced.add(photo);
    }
  }
  if (bundle.settings.staticQrFilename) {
    referenced.add(bundle.settings.staticQrFilename);
  }

  for (const [filename, base64] of Object.entries(bundle.images)) {
    if (referenced.has(filename) && base64.trim().length > 0) {
      await writeImageBase64(filename, base64);
    }
  }

  if (mode === 'overwrite') {
    await repo.restoreBackupOverwrite(bundle);
    pruneOrphanImages([...referenced]);
  } else {
    await repo.restoreBackupMerge(bundle);
  }
}
