import { formatDateVi, formatVnd, toLocalDateKey } from './format';
import type { AppSettings, Customer, Transaction } from './types';

export interface DebtStatementInput {
  customer: Customer;
  unpaidDebts: Transaction[];
  balance: number;
  settings: AppSettings;
}

export function buildDebtStatementText({
  customer,
  unpaidDebts,
  balance,
  settings,
}: DebtStatementInput): string {
  const lines: string[] = [];
  const shopName = settings.shopName.trim();

  lines.push(shopName ? `[${shopName}] THÔNG BÁO CÔNG NỢ` : 'THÔNG BÁO CÔNG NỢ');
  lines.push(`Khách hàng: ${customer.name}`);
  lines.push(`Tổng nợ hiện tại: ${formatVnd(balance)}`);

  if (balance > 0 && customer.dueDate) {
    lines.push(`Hạn hẹn trả: ${formatDateVi(customer.dueDate)}`);
  }

  if (unpaidDebts.length > 0) {
    lines.push('');
    lines.push('Chi tiết các khoản chưa tất toán:');
    const sorted = [...unpaidDebts].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    for (const item of sorted) {
      const parsedDate = new Date(item.occurredAt);
      const dateKey = Number.isNaN(parsedDate.getTime())
        ? item.occurredAt.slice(0, 10)
        : toLocalDateKey(parsedDate);
      const dateStr = formatDateVi(dateKey);
      const notePart = item.note.trim() ? ` - ${item.note.trim()}` : '';
      lines.push(`• ${dateStr}: ${formatVnd(item.amount)}${notePart}`);
    }
  }

  const hasBankInfo =
    Boolean(settings.bankAccount.trim()) &&
    (Boolean(settings.bankShortName.trim()) || Boolean(settings.bankBin.trim()));

  if (hasBankInfo) {
    lines.push('');
    lines.push('Thông tin chuyển khoản:');
    const bankLabel = settings.bankShortName.trim() || `BIN ${settings.bankBin.trim()}`;
    lines.push(`Ngân hàng: ${bankLabel}`);
    lines.push(`STK: ${settings.bankAccount.trim()}`);
    if (settings.bankAccountName.trim()) {
      lines.push(`Chủ TK: ${settings.bankAccountName.trim()}`);
    }
  }

  lines.push('');
  lines.push('Cảm ơn anh/chị đã ủng hộ cửa hàng!');
  return lines.join('\n');
}
