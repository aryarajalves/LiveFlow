import { describe, it, expect } from 'vitest';
import { normalizePhoneNoSpaces, combineDdiAndPhone } from './phoneFormat';

describe('phoneFormat (Telefones sem espaço em todos os casos)', () => {
  it('remove todos os espaços do número de telefone', () => {
    expect(normalizePhoneNoSpaces('+55 85 98814 6141')).toBe('+5585988146141');
    expect(normalizePhoneNoSpaces('+55 85988146142')).toBe('+5585988146142');
    expect(normalizePhoneNoSpaces(' (11) 99999-8888 ')).toBe('(11)99999-8888');
    expect(normalizePhoneNoSpaces('')).toBe('');
  });

  it('combina DDI e número sem nenhum espaço', () => {
    expect(combineDdiAndPhone('55', '85 988146141')).toBe('+5585988146141');
    expect(combineDdiAndPhone('351', '912 345 678')).toBe('+351912345678');
    expect(combineDdiAndPhone('55', '+55 85988146141')).toBe('+5585988146141');
  });
});
