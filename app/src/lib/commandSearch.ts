export function normalizeCommand(value: string) {
  return value.toLocaleLowerCase('ru').replaceAll('ё', 'е').normalize('NFKC');
}

export function commandRanker(query: string) {
  const needle = normalizeCommand(query).trim();
  const words = needle.split(/\s+/);
  return (text: string) => {
    if (!needle) return 1;
    if (text.startsWith(needle)) return 100;
    if (text.includes(needle)) return 70;
    if (words.every(word => text.includes(word))) return 50;
    let at = 0;
    for (const char of text) {
      if (char === needle[at] && ++at === needle.length) return 10;
    }
    return 0;
  };
}

export function commandScore(label: string, query: string) {
  return commandRanker(query)(normalizeCommand(label));
}
