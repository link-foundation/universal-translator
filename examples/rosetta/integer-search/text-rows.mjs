// A marker outside Unicode keeps empty results distinct from embedded newlines.
export const endrow = 0x110000;
export const scalars = (text) => Array.from(text, (c) => c.codePointAt(0));
export const rows = (...texts) => texts.flatMap((s) => [...scalars(s), endrow]);
