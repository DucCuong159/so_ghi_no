import { z } from 'zod';
import { parseDateKeyToUtcDays, parsePhotoFilenames } from './format';
import { InvalidBackupError, type BackupBundle } from './types';

const SAFE_RECEIPT_PATH_RE = /^receipts\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png)$/i;

function isSafeReceiptFilename(name: string): boolean {
  return !name.includes('..') && SAFE_RECEIPT_PATH_RE.test(name);
}

const receiptFilenameSchema = z
  .string()
  .refine(isSafeReceiptFilename, { message: 'Đường dẫn ảnh không hợp lệ' });

const transactionPhotoFieldSchema = z
  .string()
  .refine(
    (raw) => {
      const list = parsePhotoFilenames(raw);
      return list.length > 0 && list.every(isSafeReceiptFilename);
    },
    { message: 'Đường dẫn ảnh không hợp lệ' }
  );

const customerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  phone: z.string(),
  note: z.string(),
  dueDate: z
    .string()
    .refine((v) => parseDateKeyToUtcDays(v) !== null, { message: 'Ngày hẹn trả không hợp lệ' })
    .nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const transactionSchema = z.object({
  id: z.string().min(1),
  customerId: z.string().min(1),
  type: z.enum(['debt', 'payoff']),
  amount: z.number().int().positive(),
  note: z.string(),
  photoFilename: transactionPhotoFieldSchema.nullable(),
  settledByPayoffId: z.string().min(1).nullable(),
  occurredAt: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const settingsSchema = z.object({
  shopName: z.string(),
  themeMode: z.enum(['system', 'light', 'dark']),
  notificationsEnabled: z.boolean(),
  reminderHour: z.number().int().min(0).max(23),
  bankBin: z.string(),
  bankShortName: z.string(),
  bankAccount: z.string(),
  bankAccountName: z.string(),
  qrMode: z.enum(['vietqr', 'static_image']),
  staticQrFilename: receiptFilenameSchema.nullable(),
});

const backupBundleSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  settings: settingsSchema,
  customers: z.array(customerSchema),
  transactions: z.array(transactionSchema),
  images: z.record(receiptFilenameSchema, z.string()),
});

export function parseAndValidateBackup(rawJson: string): BackupBundle {
  let decoded: unknown;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    throw new InvalidBackupError('File không phải định dạng JSON hợp lệ.');
  }

  const parsed = backupBundleSchema.safeParse(decoded);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const detail = firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : 'Cấu trúc sai';
    throw new InvalidBackupError(`Dữ liệu sao lưu không hợp lệ (${detail}).`);
  }

  const bundle = parsed.data;
  const customerIds = new Set<string>();
  for (const c of bundle.customers) {
    if (customerIds.has(c.id)) {
      throw new InvalidBackupError(`Trùng mã khách hàng: ${c.id}`);
    }
    customerIds.add(c.id);
  }

  const txById = new Map<string, (typeof bundle.transactions)[number]>();
  for (const t of bundle.transactions) {
    if (txById.has(t.id)) {
      throw new InvalidBackupError(`Trùng mã giao dịch: ${t.id}`);
    }
    if (!customerIds.has(t.customerId)) {
      throw new InvalidBackupError(`Giao dịch ${t.id} tham chiếu khách hàng không tồn tại.`);
    }
    txById.set(t.id, t);
  }

  for (const t of bundle.transactions) {
    if (t.settledByPayoffId !== null) {
      if (t.type !== 'debt') {
        throw new InvalidBackupError(`Giao dịch tất toán ${t.id} không thể bị gắn vào kỳ khác.`);
      }
      const payoff = txById.get(t.settledByPayoffId);
      if (!payoff || payoff.type !== 'payoff' || payoff.customerId !== t.customerId) {
        throw new InvalidBackupError(
          `Giao dịch ${t.id} tham chiếu lần trả hết không hợp lệ: ${t.settledByPayoffId}`
        );
      }
    }
  }

  return bundle;
}
