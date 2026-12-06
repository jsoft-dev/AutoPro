export function isValidPlatePrefix(value: string): boolean {
  const p = value.trim().toUpperCase();
  return /^[A-Z]{1,7}$/.test(p);
}

export function isValidPlateSuffix(value: string): boolean {
  const s = value.trim();
  return /^[0-9]{1,7}$/.test(s);
}

export function platePairValidationMessage(prefix: string, suffix: string): string | null {
  if (!prefix.trim() || !suffix.trim()) {
    return 'Enter both plate letters and numbers.';
  }
  if (!isValidPlatePrefix(prefix)) {
    return 'Plate letters must be A–Z only (e.g. CAP, VO).';
  }
  if (!isValidPlateSuffix(suffix)) {
    return 'Plate numbers must be digits only (e.g. 1234).';
  }
  return null;
}

export function formatPlate(prefix: string, suffix: string): string {
  return `${prefix.trim().toUpperCase()}-${suffix.trim()}`;
}