import type { PaperPosition } from '../types/market';

export function formatMoney(value: number, currency: 'TL' | 'USD' = 'TL'): string {
  if (!Number.isFinite(value)) return `0 ${currency}`;
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
    maximumFractionDigits: Math.abs(value) >= 1000 ? 2 : 2,
  }).format(value);
  return currency === 'USD' ? `$${formatted}` : `${formatted} ₺`;
}

export function formatPrice(value: number, currency: 'TL' | 'USD' = 'TL'): string {
  if (!Number.isFinite(value)) return '-';
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return currency === 'USD' ? `$${formatted}` : `${formatted} ₺`;
}

export function formatPercent(value: number, includeSign = true): string {
  if (!Number.isFinite(value)) return '0,00%';
  const sign = includeSign && value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function formatDateTime(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

export function calculatePositionMetrics(pos: PaperPosition) {
  const cost = pos.shares * pos.entryPrice;
  const value = pos.shares * pos.currentPrice;
  const pnl = value - cost;
  const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
  const riskToStop =
    pos.stopLoss && pos.stopLoss > 0 && pos.stopLoss < pos.currentPrice
      ? (pos.currentPrice - pos.stopLoss) * pos.shares
      : 0;
  return { cost, value, pnl, pnlPct, riskToStop };
}

export function exportTradesToCsv(rows: Array<Record<string, string | number>>, filename: string) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ].join('\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
