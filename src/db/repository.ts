import {
  computeDueStatus,
  generateUuid,
  isValidVietnamPhone,
  normalizePhoneForDial,
  normalizeSearchText,
  parsePhotoFilenames,
  toLocalDateKey,
} from '../domain/format';
import {
  DEFAULT_APP_SETTINGS,
  InvalidPayoffError,
  TransactionLockedError,
  type AppSettings,
  type BackupBundle,
  type BackupDataPayload,
  type Customer,
  type CustomerFilter,
  type CustomerSort,
  type CustomerSummary,
  type QrMode,
  type ThemeMode,
  type Transaction,
  type TransactionType,
} from '../domain/types';
import type { SqlExecutor } from './executor';

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  note: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

interface CustomerSummaryRow extends CustomerRow {
  balance: number | null;
  unpaid_count: number | null;
  last_tx_at: string | null;
}

interface TransactionRow {
  id: string;
  customer_id: string;
  type: TransactionType;
  amount: number;
  note: string;
  photo_filename: string | null;
  settled_by_payoff_id: string | null;
  occurred_at: string;
  created_at: string;
  updated_at: string;
}

interface SettingRow {
  key: string;
  value: string;
}

function mapCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    note: row.note,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    customerId: row.customer_id,
    type: row.type,
    amount: Number(row.amount),
    note: row.note,
    photoFilename: row.photo_filename,
    settledByPayoffId: row.settled_by_payoff_id,
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toCustomerSummary(row: CustomerSummaryRow, todayKey: string): CustomerSummary {
  const balance = Number(row.balance ?? 0);
  const unpaidCount = Number(row.unpaid_count ?? 0);
  const { status, daysDelta } = computeDueStatus(balance, row.due_date, todayKey);
  const lastActivityAt =
    row.last_tx_at && row.last_tx_at > row.updated_at ? row.last_tx_at : row.updated_at;

  return {
    ...mapCustomer(row),
    balance,
    unpaidCount,
    dueStatus: status,
    daysDelta,
    lastActivityAt,
  };
}

function assertPositiveInteger(amount: number): number {
  const rounded = Math.round(amount);
  if (!Number.isFinite(amount) || rounded <= 0 || rounded !== amount) {
    throw new Error('Số tiền phải là số nguyên dương lớn hơn 0.');
  }
  return rounded;
}

const SETTING_KEYS = {
  shopName: 'shop_name',
  themeMode: 'theme_mode',
  notificationsEnabled: 'notifications_enabled',
  reminderHour: 'reminder_hour',
  bankBin: 'bank_bin',
  bankShortName: 'bank_short_name',
  bankAccount: 'bank_account',
  bankAccountName: 'bank_account_name',
  qrMode: 'qr_mode',
  staticQrFilename: 'static_qr_filename',
} as const;

export interface ListCustomersOptions {
  search?: string;
  filter?: CustomerFilter;
  sort?: CustomerSort;
  todayKey?: string;
}

export interface CustomerInput {
  name: string;
  phone?: string;
  note?: string;
  dueDate?: string | null;
}

export interface AddDebtInput {
  customerId: string;
  amount: number;
  note?: string;
  photoFilename?: string | null;
  occurredAt?: string;
}

export interface PayoffInput {
  customerId: string;
  note?: string;
  photoFilename?: string | null;
  occurredAt?: string;
}

export class DebtRepository {
  constructor(private readonly db: SqlExecutor) {}

  async createCustomer(input: CustomerInput): Promise<Customer> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Tên khách hàng không được để trống.');
    }
    const rawPhone = (input.phone ?? '').trim();
    const phone = rawPhone ? normalizePhoneForDial(rawPhone) : '';
    if (phone && !isValidVietnamPhone(phone)) {
      throw new Error('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
    }
    const now = new Date().toISOString();
    const customer: Customer = {
      id: generateUuid(),
      name,
      phone,
      note: (input.note ?? '').trim(),
      dueDate: input.dueDate ?? null,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.runAsync(
      `INSERT INTO customers (id, name, phone, note, due_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        customer.id,
        customer.name,
        customer.phone,
        customer.note,
        customer.dueDate,
        customer.createdAt,
        customer.updatedAt,
      ]
    );
    return customer;
  }

  async updateCustomer(id: string, input: CustomerInput): Promise<Customer> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Tên khách hàng không được để trống.');
    }
    const now = new Date().toISOString();
    const rawPhone = (input.phone ?? '').trim();
    const phone = rawPhone ? normalizePhoneForDial(rawPhone) : '';
    if (phone && !isValidVietnamPhone(phone)) {
      throw new Error('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
    }
    const note = (input.note ?? '').trim();
    const dueDate = input.dueDate ?? null;

    await this.db.runAsync(
      `UPDATE customers
       SET name = ?, phone = ?, note = ?, due_date = ?, updated_at = ?
       WHERE id = ?`,
      [name, phone, note, dueDate, now, id]
    );

    const row = await this.db.getFirstAsync<CustomerRow>(
      'SELECT * FROM customers WHERE id = ?',
      [id]
    );
    if (!row) {
      throw new Error('Không tìm thấy khách hàng.');
    }
    return mapCustomer(row);
  }

  async updateCustomerDueDate(id: string, dueDate: string | null): Promise<void> {
    await this.db.runAsync(
      'UPDATE customers SET due_date = ?, updated_at = ? WHERE id = ?',
      [dueDate, new Date().toISOString(), id]
    );
  }

  async deleteCustomer(id: string): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ photo_filename: string }>(
      'SELECT photo_filename FROM transactions WHERE customer_id = ? AND photo_filename IS NOT NULL',
      [id]
    );
    await this.db.runAsync('DELETE FROM customers WHERE id = ?', [id]);
    return rows.flatMap((r) => parsePhotoFilenames(r.photo_filename));
  }

  async getCustomerSummary(
    id: string,
    todayKey: string = toLocalDateKey()
  ): Promise<CustomerSummary | null> {
    const row = await this.db.getFirstAsync<CustomerSummaryRow>(
      `SELECT c.*,
              COALESCE(SUM(CASE WHEN t.type = 'debt' AND t.settled_by_payoff_id IS NULL THEN t.amount ELSE 0 END), 0) AS balance,
              COALESCE(SUM(CASE WHEN t.type = 'debt' AND t.settled_by_payoff_id IS NULL THEN 1 ELSE 0 END), 0) AS unpaid_count,
              MAX(t.occurred_at) AS last_tx_at
       FROM customers c
       LEFT JOIN transactions t ON t.customer_id = c.id
       WHERE c.id = ?
       GROUP BY c.id`,
      [id]
    );
    return row ? toCustomerSummary(row, todayKey) : null;
  }

  async listCustomers(options: ListCustomersOptions = {}): Promise<CustomerSummary[]> {
    const todayKey = options.todayKey ?? toLocalDateKey();
    const filter: CustomerFilter = options.filter ?? 'active_debt';
    const sort: CustomerSort = options.sort ?? 'balance_desc';
    const query = normalizeSearchText(options.search ?? '');

    const rows = await this.db.getAllAsync<CustomerSummaryRow>(
      `SELECT c.*,
              COALESCE(SUM(CASE WHEN t.type = 'debt' AND t.settled_by_payoff_id IS NULL THEN t.amount ELSE 0 END), 0) AS balance,
              COALESCE(SUM(CASE WHEN t.type = 'debt' AND t.settled_by_payoff_id IS NULL THEN 1 ELSE 0 END), 0) AS unpaid_count,
              MAX(t.occurred_at) AS last_tx_at
       FROM customers c
       LEFT JOIN transactions t ON t.customer_id = c.id
       GROUP BY c.id`
    );

    let items = rows.map((r) => toCustomerSummary(r, todayKey));

    if (query) {
      items = items.filter((c) => {
        const haystack = normalizeSearchText(`${c.name} ${c.phone} ${c.note}`);
        return haystack.includes(query);
      });
    }

    switch (filter) {
      case 'active_debt':
        items = items.filter((c) => c.balance > 0);
        break;
      case 'overdue':
        items = items.filter((c) => c.dueStatus === 'overdue');
        break;
      case 'due_soon':
        items = items.filter((c) => c.dueStatus === 'due_soon');
        break;
      case 'settled':
        items = items.filter((c) => c.balance === 0);
        break;
      case 'all':
        break;
    }

    items.sort((a, b) => {
      switch (sort) {
        case 'balance_desc':
          if (b.balance !== a.balance) return b.balance - a.balance;
          return a.name.localeCompare(b.name, 'vi');
        case 'due_soon': {
          const aHas = a.balance > 0 && a.dueDate !== null;
          const bHas = b.balance > 0 && b.dueDate !== null;
          if (aHas && !bHas) return -1;
          if (!aHas && bHas) return 1;
          if (aHas && bHas && a.dueDate !== b.dueDate) {
            return a.dueDate!.localeCompare(b.dueDate!);
          }
          return b.balance - a.balance;
        }
        case 'updated_desc':
          return b.lastActivityAt.localeCompare(a.lastActivityAt);
        case 'name_asc':
          return a.name.localeCompare(b.name, 'vi');
      }
    });

    return items;
  }

  async listTransactions(customerId: string): Promise<Transaction[]> {
    const rows = await this.db.getAllAsync<TransactionRow>(
      `SELECT * FROM transactions
       WHERE customer_id = ?
       ORDER BY occurred_at DESC, created_at DESC, rowid DESC`,
      [customerId]
    );
    return rows.map(mapTransaction);
  }

  async getLatestPayoffId(customerId: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ id: string }>(
      `SELECT id FROM transactions
       WHERE customer_id = ? AND type = 'payoff'
       ORDER BY occurred_at DESC, created_at DESC, rowid DESC
       LIMIT 1`,
      [customerId]
    );
    return row?.id ?? null;
  }

  async addDebt(input: AddDebtInput): Promise<Transaction> {
    const amount = assertPositiveInteger(input.amount);
    const now = new Date().toISOString();
    const tx: Transaction = {
      id: generateUuid(),
      customerId: input.customerId,
      type: 'debt',
      amount,
      note: (input.note ?? '').trim(),
      photoFilename: input.photoFilename ?? null,
      settledByPayoffId: null,
      occurredAt: input.occurredAt ?? now,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO transactions (
           id, customer_id, type, amount, note, photo_filename, settled_by_payoff_id, occurred_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
        [
          tx.id,
          tx.customerId,
          tx.type,
          tx.amount,
          tx.note,
          tx.photoFilename,
          tx.occurredAt,
          tx.createdAt,
          tx.updatedAt,
        ]
      );
      await this.db.runAsync('UPDATE customers SET updated_at = ? WHERE id = ?', [
        now,
        tx.customerId,
      ]);
    });

    return tx;
  }

  async updateDebt(
    id: string,
    input: { amount: number; note?: string; photoFilename?: string | null; occurredAt?: string }
  ): Promise<Transaction> {
    const amount = assertPositiveInteger(input.amount);
    const now = new Date().toISOString();

    return this.db.withTransactionAsync(async () => {
      const existing = await this.db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?',
        [id]
      );
      if (!existing) {
        throw new Error('Không tìm thấy giao dịch.');
      }
      if (existing.type !== 'debt' || existing.settled_by_payoff_id !== null) {
        throw new TransactionLockedError();
      }

      const note = (input.note ?? existing.note).trim();
      const photoFilename =
        input.photoFilename === undefined ? existing.photo_filename : input.photoFilename;
      const occurredAt = input.occurredAt ?? existing.occurred_at;

      await this.db.runAsync(
        `UPDATE transactions
         SET amount = ?, note = ?, photo_filename = ?, occurred_at = ?, updated_at = ?
         WHERE id = ?`,
        [amount, note, photoFilename, occurredAt, now, id]
      );
      await this.db.runAsync('UPDATE customers SET updated_at = ? WHERE id = ?', [
        now,
        existing.customer_id,
      ]);

      return {
        ...mapTransaction(existing),
        amount,
        note,
        photoFilename,
        occurredAt,
        updatedAt: now,
      };
    });
  }

  async deleteOpenDebt(id: string): Promise<string | null> {
    return this.db.withTransactionAsync(async () => {
      const existing = await this.db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?',
        [id]
      );
      if (!existing) {
        throw new Error('Không tìm thấy giao dịch.');
      }
      if (existing.type !== 'debt' || existing.settled_by_payoff_id !== null) {
        throw new TransactionLockedError();
      }

      await this.db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
      await this.db.runAsync('UPDATE customers SET updated_at = ? WHERE id = ?', [
        new Date().toISOString(),
        existing.customer_id,
      ]);
      return existing.photo_filename;
    });
  }

  async payoffCustomer(input: PayoffInput): Promise<Transaction> {
    const now = new Date().toISOString();
    const occurredAt = input.occurredAt ?? now;

    return this.db.withTransactionAsync(async () => {
      const totalRow = await this.db.getFirstAsync<{ total: number | null }>(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM transactions
         WHERE customer_id = ? AND type = 'debt' AND settled_by_payoff_id IS NULL`,
        [input.customerId]
      );
      const total = Number(totalRow?.total ?? 0);
      if (total <= 0) {
        throw new InvalidPayoffError();
      }

      const payoff: Transaction = {
        id: generateUuid(),
        customerId: input.customerId,
        type: 'payoff',
        amount: total,
        note: (input.note ?? 'Trả hết công nợ').trim(),
        photoFilename: input.photoFilename ?? null,
        settledByPayoffId: null,
        occurredAt,
        createdAt: now,
        updatedAt: now,
      };

      await this.db.runAsync(
        `INSERT INTO transactions (
           id, customer_id, type, amount, note, photo_filename, settled_by_payoff_id, occurred_at, created_at, updated_at
         ) VALUES (?, ?, 'payoff', ?, ?, ?, NULL, ?, ?, ?)`,
        [
          payoff.id,
          payoff.customerId,
          payoff.amount,
          payoff.note,
          payoff.photoFilename,
          payoff.occurredAt,
          payoff.createdAt,
          payoff.updatedAt,
        ]
      );

      await this.db.runAsync(
        `UPDATE transactions
         SET settled_by_payoff_id = ?, updated_at = ?
         WHERE customer_id = ? AND type = 'debt' AND settled_by_payoff_id IS NULL`,
        [payoff.id, now, input.customerId]
      );

      await this.db.runAsync(
        'UPDATE customers SET due_date = NULL, updated_at = ? WHERE id = ?',
        [now, input.customerId]
      );

      return payoff;
    });
  }

  async undoLatestPayoff(payoffId: string): Promise<string | null> {
    const now = new Date().toISOString();

    return this.db.withTransactionAsync(async () => {
      const existing = await this.db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?',
        [payoffId]
      );
      if (!existing || existing.type !== 'payoff') {
        throw new TransactionLockedError('Không tìm thấy giao dịch trả hết hợp lệ.');
      }

      const latestId = await this.getLatestPayoffId(existing.customer_id);
      if (latestId !== payoffId) {
        throw new TransactionLockedError(
          'Chỉ có thể hoàn tác lần Trả hết gần nhất của khách hàng.'
        );
      }

      await this.db.runAsync(
        `UPDATE transactions
         SET settled_by_payoff_id = NULL, updated_at = ?
         WHERE settled_by_payoff_id = ?`,
        [now, payoffId]
      );
      await this.db.runAsync('DELETE FROM transactions WHERE id = ?', [payoffId]);
      await this.db.runAsync('UPDATE customers SET updated_at = ? WHERE id = ?', [
        now,
        existing.customer_id,
      ]);

      return existing.photo_filename;
    });
  }

  async getSettings(): Promise<AppSettings> {
    const rows = await this.db.getAllAsync<SettingRow>('SELECT key, value FROM settings');
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const themeRaw = map.get(SETTING_KEYS.themeMode);
    const themeMode: ThemeMode =
      themeRaw === 'light' || themeRaw === 'dark' || themeRaw === 'system'
        ? themeRaw
        : DEFAULT_APP_SETTINGS.themeMode;

    const qrRaw = map.get(SETTING_KEYS.qrMode);
    const qrMode: QrMode =
      qrRaw === 'vietqr' || qrRaw === 'static_image' ? qrRaw : DEFAULT_APP_SETTINGS.qrMode;

    const notifRaw = map.get(SETTING_KEYS.notificationsEnabled);
    const notificationsEnabled =
      notifRaw === undefined ? DEFAULT_APP_SETTINGS.notificationsEnabled : notifRaw === 'true';

    const hourRaw = Number(map.get(SETTING_KEYS.reminderHour));
    const reminderHour =
      Number.isInteger(hourRaw) && hourRaw >= 0 && hourRaw <= 23
        ? hourRaw
        : DEFAULT_APP_SETTINGS.reminderHour;

    const staticQr = map.get(SETTING_KEYS.staticQrFilename);

    return {
      shopName: map.get(SETTING_KEYS.shopName) ?? DEFAULT_APP_SETTINGS.shopName,
      themeMode,
      notificationsEnabled,
      reminderHour,
      bankBin: map.get(SETTING_KEYS.bankBin) ?? '',
      bankShortName: map.get(SETTING_KEYS.bankShortName) ?? '',
      bankAccount: map.get(SETTING_KEYS.bankAccount) ?? '',
      bankAccountName: map.get(SETTING_KEYS.bankAccountName) ?? '',
      qrMode,
      staticQrFilename: staticQr && staticQr.length > 0 ? staticQr : null,
    };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
    const next: AppSettings = { ...current, ...patch };
    const entries: [string, string][] = [
      [SETTING_KEYS.shopName, next.shopName],
      [SETTING_KEYS.themeMode, next.themeMode],
      [SETTING_KEYS.notificationsEnabled, String(next.notificationsEnabled)],
      [SETTING_KEYS.reminderHour, String(next.reminderHour)],
      [SETTING_KEYS.bankBin, next.bankBin],
      [SETTING_KEYS.bankShortName, next.bankShortName],
      [SETTING_KEYS.bankAccount, next.bankAccount],
      [SETTING_KEYS.bankAccountName, next.bankAccountName],
      [SETTING_KEYS.qrMode, next.qrMode],
      [SETTING_KEYS.staticQrFilename, next.staticQrFilename ?? ''],
    ];

    await this.db.withTransactionAsync(async () => {
      for (const [key, value] of entries) {
        await this.db.runAsync(
          `INSERT INTO settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, value]
        );
      }
    });
    return next;
  }

  async exportBackupData(): Promise<BackupDataPayload & { referencedImages: string[] }> {
    const [settings, customerRows, txRows] = await Promise.all([
      this.getSettings(),
      this.db.getAllAsync<CustomerRow>('SELECT * FROM customers ORDER BY created_at ASC'),
      this.db.getAllAsync<TransactionRow>('SELECT * FROM transactions ORDER BY created_at ASC'),
    ]);

    const customers = customerRows.map(mapCustomer);
    const transactions = txRows.map(mapTransaction);
    const imageSet = new Set<string>();
    for (const tx of transactions) {
      for (const photo of parsePhotoFilenames(tx.photoFilename)) {
        imageSet.add(photo);
      }
    }
    if (settings.staticQrFilename) {
      imageSet.add(settings.staticQrFilename);
    }

    return {
      settings,
      customers,
      transactions,
      referencedImages: [...imageSet],
    };
  }

  async restoreBackupOverwrite(bundle: BackupBundle): Promise<void> {
    const sortedTxs = [...bundle.transactions].sort((a, b) => {
      const aRoot = a.settledByPayoffId === null ? 0 : 1;
      const bRoot = b.settledByPayoffId === null ? 0 : 1;
      return aRoot - bRoot;
    });

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM transactions');
      await this.db.runAsync('DELETE FROM customers');

      for (const c of bundle.customers) {
        await this.db.runAsync(
          `INSERT INTO customers (id, name, phone, note, due_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [c.id, c.name, c.phone, c.note, c.dueDate, c.createdAt, c.updatedAt]
        );
      }

      for (const t of sortedTxs) {
        await this.db.runAsync(
          `INSERT INTO transactions (
             id, customer_id, type, amount, note, photo_filename, settled_by_payoff_id, occurred_at, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            t.id,
            t.customerId,
            t.type,
            t.amount,
            t.note,
            t.photoFilename,
            t.settledByPayoffId,
            t.occurredAt,
            t.createdAt,
            t.updatedAt,
          ]
        );
      }

      const settingsEntries: [string, string][] = [
        [SETTING_KEYS.shopName, bundle.settings.shopName],
        [SETTING_KEYS.themeMode, bundle.settings.themeMode],
        [SETTING_KEYS.notificationsEnabled, String(bundle.settings.notificationsEnabled)],
        [SETTING_KEYS.reminderHour, String(bundle.settings.reminderHour)],
        [SETTING_KEYS.bankBin, bundle.settings.bankBin],
        [SETTING_KEYS.bankShortName, bundle.settings.bankShortName],
        [SETTING_KEYS.bankAccount, bundle.settings.bankAccount],
        [SETTING_KEYS.bankAccountName, bundle.settings.bankAccountName],
        [SETTING_KEYS.qrMode, bundle.settings.qrMode],
        [SETTING_KEYS.staticQrFilename, bundle.settings.staticQrFilename ?? ''],
      ];
      for (const [key, value] of settingsEntries) {
        await this.db.runAsync(
          `INSERT INTO settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, value]
        );
      }
    });
  }

  async restoreBackupMerge(bundle: BackupBundle): Promise<void> {
    const sortedTxs = [...bundle.transactions].sort((a, b) => {
      const aRoot = a.settledByPayoffId === null ? 0 : 1;
      const bRoot = b.settledByPayoffId === null ? 0 : 1;
      return aRoot - bRoot;
    });

    await this.db.withTransactionAsync(async () => {
      for (const c of bundle.customers) {
        const existing = await this.db.getFirstAsync<{ updated_at: string }>(
          'SELECT updated_at FROM customers WHERE id = ?',
          [c.id]
        );
        if (!existing) {
          await this.db.runAsync(
            `INSERT INTO customers (id, name, phone, note, due_date, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [c.id, c.name, c.phone, c.note, c.dueDate, c.createdAt, c.updatedAt]
          );
        } else if (c.updatedAt > existing.updated_at) {
          await this.db.runAsync(
            `UPDATE customers
             SET name = ?, phone = ?, note = ?, due_date = ?, updated_at = ?
             WHERE id = ?`,
            [c.name, c.phone, c.note, c.dueDate, c.updatedAt, c.id]
          );
        }
      }

      for (const t of sortedTxs) {
        const existing = await this.db.getFirstAsync<{ updated_at: string }>(
          'SELECT updated_at FROM transactions WHERE id = ?',
          [t.id]
        );
        if (!existing) {
          await this.db.runAsync(
            `INSERT INTO transactions (
               id, customer_id, type, amount, note, photo_filename, settled_by_payoff_id, occurred_at, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              t.id,
              t.customerId,
              t.type,
              t.amount,
              t.note,
              t.photoFilename,
              t.settledByPayoffId,
              t.occurredAt,
              t.createdAt,
              t.updatedAt,
            ]
          );
        } else if (t.updatedAt > existing.updated_at) {
          await this.db.runAsync(
            `UPDATE transactions
             SET amount = ?, note = ?, photo_filename = ?, settled_by_payoff_id = ?, occurred_at = ?, updated_at = ?
             WHERE id = ? AND type = ? AND customer_id = ?`,
            [
              t.amount,
              t.note,
              t.photoFilename,
              t.settledByPayoffId,
              t.occurredAt,
              t.updatedAt,
              t.id,
              t.type,
              t.customerId,
            ]
          );
        }
      }
    });
  }
}
