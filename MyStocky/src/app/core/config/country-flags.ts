const OFFSET = 0x1F1E6;

function letterToRegionalIndicator(char: string): number {
  return OFFSET + char.toUpperCase().charCodeAt(0) - 65;
}

export function flagForCountry(code: string): string {
  if (code.length !== 2) return '';
  return String.fromCodePoint(
    letterToRegionalIndicator(code[0]),
    letterToRegionalIndicator(code[1]),
  );
}
