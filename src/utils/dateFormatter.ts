/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Formata datas no formato padrão brasileiro (DD-MM-AAAA ou DD/MM/AAAA)
 * Ex: "2026-08-25" -> "25-08-2026"
 */
export function formatDateBR(dateStr?: string | null, separator: '-' | '/' = '-'): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const datePart = trimmed.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.substring(0, 10) : trimmed;
  if (datePart.includes('-')) {
    const parts = datePart.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2]}${separator}${parts[1]}${separator}${parts[0]}`;
    }
  }
  return trimmed;
}

/**
 * Retorna a data local atual no formato YYYY-MM-DD sem deslocamento UTC
 * (evita pular para o dia seguinte após as 21h no horário de Brasília).
 */
export function getLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

