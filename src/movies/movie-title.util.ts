const CYRILLIC_LETTER_PATTERN = /[А-Яа-яЁё]/;

export function hasRussianTitle(title: string | null | undefined): boolean {
  return Boolean(title?.trim() && CYRILLIC_LETTER_PATTERN.test(title));
}
