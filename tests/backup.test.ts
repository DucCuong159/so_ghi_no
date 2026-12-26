import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrations';
import { DebtRepository } from '../src/db/repository';
import { parseAndValidateBackup } from '../src/domain/backupSchema';
import { DEFAULT_APP_SETTINGS, InvalidBackupError, type BackupBundle } from '../src/domain/types';
import { createTestSqliteExecutor } from './sqliteTestHelper';

describe('backup schema validation & restore', () => {
  let repo: DebtRepository;
  let close: () => void;

  beforeEach(async () => {
    const setup = createTestSqliteExecutor();
    close = setup.close;
    await runMigrations(setup.executor);
    repo = new DebtRepository(setup.executor);
  });

  afterEach(() => {
    close();
  });

  const makeValidBundle = (): BackupBundle => ({
    schemaVersion: 1,
    exportedAt: '2026-12-26T10:00:00.000Z',
    settings: { ...DEFAULT_APP_SETTINGS, shopName: 'Shop Backup' },
    customers: [
      {
        id: 'cust-1',
        name: 'Khách Backup',
        phone: '0911111111',
        note: '',
        dueDate: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    transactions: [
      {
        id: 'payoff-1',
        customerId: 'cust-1',
        type: 'payoff',
        amount: 100000,
        note: 'CK',
        photoFilename: null,
        settledByPayoffId: null,
        occurredAt: '2026-12-05T00:00:00.000Z',
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
      },
      {
        id: 'debt-1',
        customerId: 'cust-1',
        type: 'debt',
        amount: 100000,
        note: 'Gạo',
        photoFilename: 'receipts/r1.jpg',
        settledByPayoffId: 'payoff-1',
        occurredAt: '2026-12-02T00:00:00.000Z',
        createdAt: '2026-12-02T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
      },
    ],
    images: { 'receipts/r1.jpg': 'ZmFrZQ==' },
  });

  it('validates a well-formed backup bundle', () => {
    const raw = JSON.stringify(makeValidBundle());
    const parsed = parseAndValidateBackup(raw);
    expect(parsed.customers.length).toBe(1);
    expect(parsed.transactions.length).toBe(2);
    expect(parsed.images['receipts/r1.jpg']).toBe('ZmFrZQ==');
  });

  it('rejects malformed JSON, wrong schemaVersion, negative amounts, and dangling foreign keys', () => {
    expect(() => parseAndValidateBackup('{bad json')).toThrow(InvalidBackupError);

    const wrongVersion = { ...makeValidBundle(), schemaVersion: 99 };
    expect(() => parseAndValidateBackup(JSON.stringify(wrongVersion))).toThrow(InvalidBackupError);

    const badAmount = makeValidBundle();
    badAmount.transactions[0]!.amount = -500;
    expect(() => parseAndValidateBackup(JSON.stringify(badAmount))).toThrow(InvalidBackupError);

    const missingCustomer = makeValidBundle();
    missingCustomer.transactions[0]!.customerId = 'unknown-cust';
    expect(() => parseAndValidateBackup(JSON.stringify(missingCustomer))).toThrow(InvalidBackupError);

    const danglingPayoff = makeValidBundle();
    danglingPayoff.transactions[1]!.settledByPayoffId = 'missing-payoff';
    expect(() => parseAndValidateBackup(JSON.stringify(danglingPayoff))).toThrow(InvalidBackupError);

    const traversalPhoto = makeValidBundle();
    traversalPhoto.images = { 'receipts/../evil.jpg': 'ZmFrZQ==' };
    expect(() => parseAndValidateBackup(JSON.stringify(traversalPhoto))).toThrow(InvalidBackupError);

    const invalidDate = makeValidBundle();
    invalidDate.customers[0]!.dueDate = '2026-02-31';
    expect(() => parseAndValidateBackup(JSON.stringify(invalidDate))).toThrow(InvalidBackupError);

    const multiPhotoBundle = makeValidBundle();
    multiPhotoBundle.transactions[1]!.photoFilename = '["receipts/r1.jpg","receipts/r2.jpg"]';
    multiPhotoBundle.images['receipts/r2.jpg'] = 'ZmFrZTI=';
    expect(parseAndValidateBackup(JSON.stringify(multiPhotoBundle)).transactions[1]?.photoFilename).toBe(
      '["receipts/r1.jpg","receipts/r2.jpg"]'
    );

    const badMultiPhoto = makeValidBundle();
    badMultiPhoto.transactions[1]!.photoFilename = '["receipts/r1.jpg","receipts/../evil.jpg"]';
    expect(() => parseAndValidateBackup(JSON.stringify(badMultiPhoto))).toThrow(InvalidBackupError);
  });

  it('exports backup data and referenced image filenames including multi-photo entries', async () => {
    const c = await repo.createCustomer({ name: 'A' });
    await repo.addDebt({
      customerId: c.id,
      amount: 50000,
      note: 'Test',
      photoFilename: '["receipts/p1.jpg","receipts/p2.jpg"]',
    });
    await repo.updateSettings({ staticQrFilename: 'receipts/qr.jpg' });

    const exported = await repo.exportBackupData();
    expect(exported.customers.length).toBe(1);
    expect(exported.transactions.length).toBe(1);
    expect(exported.referencedImages.sort()).toEqual([
      'receipts/p1.jpg',
      'receipts/p2.jpg',
      'receipts/qr.jpg',
    ]);
  });

  it('restores overwrite by replacing all existing data', async () => {
    await repo.createCustomer({ name: 'Local Old' });
    const bundle = makeValidBundle();

    await repo.restoreBackupOverwrite(bundle);

    const customers = await repo.listCustomers({ filter: 'all' });
    expect(customers.map((c) => c.id)).toEqual(['cust-1']);
    expect((await repo.getSettings()).shopName).toBe('Shop Backup');
    expect((await repo.listTransactions('cust-1')).length).toBe(2);
  });

  it('restores merge keeping local-only records and preferring newer updated_at on conflict', async () => {
    // Seed local-only customer + conflicting customer with older updatedAt
    const localOnly = await repo.createCustomer({ name: 'Chỉ có trên máy' });
    await repo.addDebt({ customerId: localOnly.id, amount: 40000, note: 'Local' });

    const initialOlder = makeValidBundle();
    initialOlder.customers[0]!.name = 'Tên Cũ';
    initialOlder.customers[0]!.updatedAt = '2026-12-01T00:00:00.000Z';
    await repo.restoreBackupMerge(initialOlder);

    // Now merge a newer backup for cust-1
    const newer = makeValidBundle();
    newer.customers[0]!.name = 'Tên Mới Từ Backup';
    newer.customers[0]!.updatedAt = '2026-12-20T00:00:00.000Z';
    newer.transactions.push({
      id: 'debt-2',
      customerId: 'cust-1',
      type: 'debt',
      amount: 75000,
      note: 'Nợ mới',
      photoFilename: null,
      settledByPayoffId: null,
      occurredAt: '2026-12-20T00:00:00.000Z',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    });

    await repo.restoreBackupMerge(newer);

    const all = await repo.listCustomers({ filter: 'all' });
    expect(all.length).toBe(2);
    const merged = all.find((c) => c.id === 'cust-1');
    expect(merged?.name).toBe('Tên Mới Từ Backup');
    expect(merged?.balance).toBe(75000);
    expect(all.find((c) => c.id === localOnly.id)?.balance).toBe(40000);
  });
});
