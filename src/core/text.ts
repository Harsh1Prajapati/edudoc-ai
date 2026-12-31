/** Small helpers for English text. */
const SHORT = /(?:\b(?:e\.g|i\.e|etc|viz|cf|vs|fig|figs|eq|eqs|no|nos|dr|mr|mrs|ms|prof|st|approx|ref|sec|ch|vol|pp|p|al|inc|ltd|co)|\b[A-Z])\.$/i;

export function sentencesOf(text: string): string[] {
  const parts: string[] = [];
  let begin = 0;
  for (const match of text.matchAll(/[.?!]["”’)]?(?=\s+["“‘(]?[A-Z0-9])/g)) {
    const end = match.index + match[0].length;
    const part = text.slice(begin, end);
    if (match[0].startsWith(".") && (SHORT.test(part) || /^\s*\(?[\da-zA-Z]{1,3}\.$/.test(part))) continue;
    parts.push(part.trim());
    begin = end;
  }
  parts.push(text.slice(begin).trim());
  return parts.filter(Boolean);
}

export const wordsOf = (text: string): string[] => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*[\p{L}\p{N}]|[\p{L}\p{N}]/gu) ?? [];

/** "processes" and "process" are one word. */
export function singular(word: string): string {
  const w = word.toLowerCase().replace(/[’']s?$/, "");
  if (w.length < 4 || /(ss|us|is|ics|ous)$/.test(w)) return w;
  if (/(ch|sh|x|ss|z)es$/.test(w)) return w.slice(0, -2);
  if (/[^aeiou]ies$/.test(w)) return w.slice(0, -3) + "y";
  return w.endsWith("s") ? w.slice(0, -1) : w;
}
export const keyOf = (phrase: string): string => phrase.toLowerCase().replace(/\bnon-/g, "non").split(/[\s-]+/).map(singular).join(" ");

export const STOP = new Set(`a an the this that these those it its they them their there he she his her we us our you your i me my one ones who whom whose which what when where why how
and or but nor so yet if then else than as at by for from in into of off on onto out over per to up upon via with within without about above after against along among around before behind below beneath beside between beyond during except inside near outside since through throughout till toward towards under until while whereas although though because unless whether
is are was were be been being am do does did done doing have has had having can could may might must shall should will would need ought let
not no only own same such too very just also even ever never always often sometimes usually generally typically mostly mainly simply actually really quite rather almost nearly already still again once twice here now later soon today however therefore thus hence moreover furthermore meanwhile instead otherwise likewise similarly
all any both each either every few fewer less lot many more most much neither none other others another several some enough various different certain particular specific general common main major minor important necessary possible able available similar entire whole single first second third fourth fifth last next previous following two three four five six seven eight nine ten hundred thousand million
get gets got give gives given giving go goes going gone make makes made making take takes taken taking use uses used using see sees seen show shows shown showing know knows known say says said tell think call called calls find finds found keep keeps put puts set sets want look looks help helps let lets become becomes became come comes came begin begins start starts end ends happen happens occur occurs mean means refer refers referred include includes included including contain contains consist consists allow allows allowed provide provides provided require requires required depend depends describe describes described explain explains define defines defined consider considered discuss discussed learn note notes read write work works working try ask move moves change changes changed increase increases increased decrease decreases decreased cause causes caused result results resulting lead leads based related involved involve involves represent represents relate
way ways thing things part parts kind kinds type types example examples case cases number numbers amount amounts time times year years day days people person man point points place places fact idea ideas question questions answer answers problem problems reason reasons set group section sections chapter figure figures table tables page unit lecture slide term terms word words name names value values form forms level levels order side line lines step steps
good better best bad new old big bigger large larger largest small smaller smallest great greater greatest high higher highest low lower lowest long longer short shorter early late right left full empty easy hard simple clear well far near back forward down away together apart alone etc eg ie vs fig`.split(/\s+/));

const VERBISH = /(?:ly|wards?)$/;
/** A phrase may start and end only with words that can name something. */
export const canName = (word: string): boolean => !STOP.has(word.toLowerCase()) && !VERBISH.test(word) && /\p{L}{2}/u.test(word);
