import { formatPaiseInr, paiseToRupeeInput, parseRupeesToPaiseString } from '../src/utils/money';

describe('formatPaiseInr & parseRupeesToPaiseString (Indian digit grouping, BigInt)', () => {
  it('formats zero, small, and lakh-scale paise amounts accurately', () => {
    expect(formatPaiseInr('0')).toBe('₹0.00');
    expect(formatPaiseInr('150050')).toBe('₹1,500.50');
    expect(formatPaiseInr('12500000')).toBe('₹1,25,000.00');
    expect(formatPaiseInr('1000000000')).toBe('₹1,00,00,000.00');
  });

  it('supports explicit plus and negative signs', () => {
    expect(formatPaiseInr('150000', { showPlus: true })).toBe('+₹1,500.00');
    expect(formatPaiseInr('-50000', { showPlus: true })).toBe('-₹500.00');
    expect(formatPaiseInr('0', { showPlus: true })).toBe('₹0.00');
  });

  it('parses decimal rupee strings to exact integer paise strings without floats', () => {
    expect(parseRupeesToPaiseString('500')).toBe('50000');
    expect(parseRupeesToPaiseString('1500.50')).toBe('150050');
    expect(parseRupeesToPaiseString('₹1,250.5')).toBe('125050');
    expect(parseRupeesToPaiseString('12.345')).toBeNull();
    expect(parseRupeesToPaiseString('')).toBeNull();
    expect(paiseToRupeeInput('150050')).toBe('1500.50');
    expect(paiseToRupeeInput('50000')).toBe('500');
  });
});
