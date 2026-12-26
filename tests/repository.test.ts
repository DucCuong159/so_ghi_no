import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrations';
import { DebtRepository } from '../src/db/repository';
import { InvalidPayoffError, TransactionLockedError } from '../src/domain/types';
import { createTestSqliteExecutor } from './sqliteTestHelper';

describe('DebtRepository (real node:sqlite)', () => {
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

  it('supports customer CRUD and aggregates running balance accurately', async () => {
    const c = await repo.createCustomer({
      name: 'Nguyễn Văn Đạt',
      phone: '0912345678',
      note: 'Khách quen đầu ngõ',
      dueDate: '2026-12-30',
    });

    await repo.addDebt({
      customerId: c.id,
      amount: 120000,
      note: 'Gạo 5kg',
      photoFilename: 'receipts/a.jpg',
    });
    await repo.addDebt({
      customerId: c.id,
      amount: 80000,
      note: 'Nước mắm',
    });

    const summary = await repo.getCustomerSummary(c.id, '2026-12-26');
    expect(summary).not.toBeNull();
    expect(summary?.balance).toBe(200000);
    expect(summary?.unpaidCount).toBe(2);
    expect(summary?.dueStatus).toBe('active');

    await repo.updateCustomer(c.id, {
      name: 'Anh Đạt',
      phone: '0912345678',
      note: 'Đổi tên',
      dueDate: '2026-12-25',
    });
    const updated = await repo.getCustomerSummary(c.id, '2026-12-26');
    expect(updated?.name).toBe('Anh Đạt');
    expect(updated?.dueStatus).toBe('overdue');
    expect(updated?.daysDelta).toBe(-1);

    await repo.deleteCustomer(c.id);
    expect(await repo.getCustomerSummary(c.id, '2026-12-26')).toBeNull();
  });

  it('supports diacritic-insensitive search, all 5 filters, and all 4 sorts', async () => {
    const today = '2026-12-26';
    const c1 = await repo.createCustomer({ name: 'Trần Bình', phone: '0901111111', note: 'tạp hóa', dueDate: '2026-12-24' });
    const c2 = await repo.createCustomer({ name: 'An Nguyễn', phone: '0902222222', note: 'sữa', dueDate: '2026-12-28' });
    const c3 = await repo.createCustomer({ name: 'Cường Lê', phone: '0903333333', note: '', dueDate: null });

    await repo.addDebt({ customerId: c1.id, amount: 300000, note: 'bia' });
    await repo.addDebt({ customerId: c2.id, amount: 500000, note: 'gạo' });
    await repo.addDebt({ customerId: c3.id, amount: 100000, note: 'bánh' });
    await repo.payoffCustomer({ customerId: c3.id });

    // Search without diacritics
    const searched = await repo.listCustomers({ search: 'binh', filter: 'all', sort: 'name_asc', todayKey: today });
    expect(searched.map((x) => x.name)).toEqual(['Trần Bình']);

    // Filters
    expect((await repo.listCustomers({ filter: 'active_debt', todayKey: today })).length).toBe(2);
    expect((await repo.listCustomers({ filter: 'overdue', todayKey: today })).map((x) => x.id)).toEqual([c1.id]);
    expect((await repo.listCustomers({ filter: 'due_soon', todayKey: today })).map((x) => x.id)).toEqual([c2.id]);
    expect((await repo.listCustomers({ filter: 'settled', todayKey: today })).map((x) => x.id)).toEqual([c3.id]);
    expect((await repo.listCustomers({ filter: 'all', todayKey: today })).length).toBe(3);

    // Sorts
    expect((await repo.listCustomers({ filter: 'all', sort: 'balance_desc', todayKey: today })).map((x) => x.id)).toEqual([
      c2.id,
      c1.id,
      c3.id,
    ]);
    expect((await repo.listCustomers({ filter: 'all', sort: 'due_soon', todayKey: today })).map((x) => x.id)).toEqual([
      c1.id,
      c2.id,
      c3.id,
    ]);
    expect((await repo.listCustomers({ filter: 'all', sort: 'name_asc', todayKey: today })).map((x) => x.id)).toEqual([
      c2.id,
      c3.id,
      c1.id,
    ]);
  });

  it('performs full 100% payoff atomically, clears due_date, and locks settled debts', async () => {
    const c = await repo.createCustomer({ name: 'Chị Lan', dueDate: '2026-12-28' });
    const d1 = await repo.addDebt({ customerId: c.id, amount: 150000, note: 'Đường' });
    const d2 = await repo.addDebt({ customerId: c.id, amount: 50000, note: 'Sữa' });

    // Edit & delete allowed before payoff
    await repo.updateDebt(d2.id, { amount: 75000, note: 'Sữa tươi' });
    expect((await repo.getCustomerSummary(c.id))?.balance).toBe(225000);

    // Payoff
    const payoff = await repo.payoffCustomer({
      customerId: c.id,
      note: 'Chuyển khoản MB',
      photoFilename: 'receipts/bill.jpg',
    });
    expect(payoff.type).toBe('payoff');
    expect(payoff.amount).toBe(225000);

    const after = await repo.getCustomerSummary(c.id);
    expect(after?.balance).toBe(0);
    expect(after?.dueDate).toBeNull();
    expect(after?.dueStatus).toBe('settled');

    // Second payoff when balance is 0 must fail
    await expect(repo.payoffCustomer({ customerId: c.id })).rejects.toBeInstanceOf(InvalidPayoffError);

    // Locked settled debt cannot be edited or deleted
    await expect(repo.updateDebt(d1.id, { amount: 10000, note: 'Sửa lén' })).rejects.toBeInstanceOf(TransactionLockedError);
    await expect(repo.deleteOpenDebt(d1.id)).rejects.toBeInstanceOf(TransactionLockedError);

    // Editing payoff itself is forbidden
    await expect(repo.updateDebt(payoff.id, { amount: 10000, note: 'hack' })).rejects.toBeInstanceOf(TransactionLockedError);
  });

  it('allows undoing only the latest payoff and reopens its exact debts', async () => {
    const c = await repo.createCustomer({ name: 'Bác Hùng' });

    // Cycle 1
    await repo.addDebt({ customerId: c.id, amount: 100000, note: 'C1' });
    const p1 = await repo.payoffCustomer({ customerId: c.id });

    // Cycle 2
    await repo.addDebt({ customerId: c.id, amount: 250000, note: 'C2' });
    const p2 = await repo.payoffCustomer({ customerId: c.id });

    // Cycle 3 open debt
    await repo.addDebt({ customerId: c.id, amount: 50000, note: 'C3' });

    // Cannot undo older payoff p1 while p2 is newer
    await expect(repo.undoLatestPayoff(p1.id)).rejects.toBeInstanceOf(TransactionLockedError);

    // Can undo latest payoff p2
    await repo.undoLatestPayoff(p2.id);

    const summary = await repo.getCustomerSummary(c.id);
    // C2 (250k) reopened + C3 (50k) still open = 300k; C1 stays settled
    expect(summary?.balance).toBe(300000);
    expect(summary?.unpaidCount).toBe(2);

    const txs = await repo.listTransactions(c.id);
    expect(txs.some((t) => t.id === p2.id)).toBe(false);
    expect(txs.some((t) => t.id === p1.id)).toBe(true);
  });

  it('persists app settings', async () => {
    const initial = await repo.getSettings();
    expect(initial.reminderHour).toBe(21);
    expect(initial.shopName).toBe('Dịch vụ Giặt Là Hải Hạ');
    expect(initial.qrMode).toBe('vietqr');

    await repo.updateSettings({
      shopName: 'Tạp hóa An Phú',
      bankBin: '970422',
      bankShortName: 'MB Bank',
      bankAccount: '0987654321',
      bankAccountName: 'TRAN VAN A',
      themeMode: 'dark',
      notificationsEnabled: false,
      qrMode: 'static_image',
      staticQrFilename: 'receipts/qr.jpg',
    });

    const saved = await repo.getSettings();
    expect(saved.shopName).toBe('Tạp hóa An Phú');
    expect(saved.bankBin).toBe('970422');
    expect(saved.themeMode).toBe('dark');
    expect(saved.notificationsEnabled).toBe(false);
    expect(saved.qrMode).toBe('static_image');
    expect(saved.staticQrFilename).toBe('receipts/qr.jpg');
  });

  it('rejects invalid phone numbers on customer create and update', async () => {
    await expect(
      repo.createCustomer({ name: 'Khách lỗi SĐT', phone: '09898989989898' })
    ).rejects.toThrow(/10 chữ số/);
    await expect(
      repo.createCustomer({ name: 'Khách thiếu 0', phone: '9123456789' })
    ).rejects.toThrow(/10 chữ số/);

    const valid = await repo.createCustomer({ name: 'Khách chuẩn', phone: '+84 912 345 678' });
    expect(valid.phone).toBe('0912345678');

    await expect(
      repo.updateCustomer(valid.id, { name: 'Khách chuẩn', phone: '091234567' })
    ).rejects.toThrow(/10 chữ số/);
  });

  it('persists custom occurredAt on addDebt and updateDebt', async () => {
    const c = await repo.createCustomer({ name: 'Khách ngày cũ' });
    const d1 = '2026-12-10T05:00:00.000Z';
    const d2 = '2026-12-15T05:00:00.000Z';

    const created = await repo.addDebt({
      customerId: c.id,
      amount: 100000,
      note: 'Giặt chăn',
      occurredAt: d1,
    });
    expect(created.occurredAt).toBe(d1);

    const updated = await repo.updateDebt(created.id, {
      amount: 120000,
      note: 'Giặt chăn lớn',
      occurredAt: d2,
    });
    expect(updated.occurredAt).toBe(d2);

    const listed = await repo.listTransactions(c.id);
    expect(listed[0]?.occurredAt).toBe(d2);
  });
});
