/**
 * Remove todos os espaços em branco de um número de telefone/WhatsApp.
 */
export function normalizePhoneNoSpaces(phone) {
  return String(phone || '').replace(/\s+/g, '');
}

/**
 * Combina o DDI selecionado com o número digitado sem nenhum espaço (ex.: +5585988146141).
 */
export function combineDdiAndPhone(ddi, phone) {
  const cleanDdi = String(ddi || '').replace(/\D+/g, '');
  const cleanNum = normalizePhoneNoSpaces(phone);
  if (!cleanNum) return '';
  if (cleanNum.startsWith('+')) return cleanNum;
  return cleanDdi ? `+${cleanDdi}${cleanNum}` : cleanNum;
}
