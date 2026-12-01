// かなの読みから、拍数（モーラ）と打鍵数を数える。
//
// 打鍵数は、かなを入力するのに押すキー（タップ）の数。漢字への変換・確定のキーとシフトキーは数えない。
// - ローマ字入力: 「最短」は IME が受け付けるうちいちばん短い打ち方（し = si、ちゃ = tya、じゃ = ja）。
//   「ヘボン式」は shi・chi・tsu・fu・ji・sha・cha のように打つ。
//   っ は次の字の子音を重ねて1打（次が母音・な行・記号などなら xtu の3打）。
//   ん は次が子音（な行・や行を除く）なら n の1打、それ以外は nn の2打
// - かな入力（JIS 配列）: かな1字につき1打、濁点・半濁点は ゛゜ のキーでもう1打。小さい字はシフトを使うだけなので1打
// - フリック入力（iPhone のテンキー型）: かな1字につき1回（タップかフリック）。
//   濁点・半濁点・小さい字は「゛゜小」のキーをタップして切り替える（ば・っ・ぁは1回、ぱ・づ・ゔは2回）
// かな以外の、そのまま打てる字（英数字・句読点・かっこ・空白・改行）はどれも1打とする。

/** ひらがなをカタカナにする（ゝゞ も ヽヾ に） */
export function toKatakana(s: string): string {
  return s.replace(/[ぁ-ゖゝゞ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
}

/** 前の字と合わせて1拍になる小さい字 */
const SMALL = new Set([...'ァィゥェォャュョヮ']);

const isKatakana = (ch: string) => /^[ァ-ヺー-ヾ]$/.test(ch);
const isKana = (ch: string) => /^[ぁ-ゖゝゞァ-ヺー-ヾ]$/.test(ch);

/** かなだけでできているか（ーを含む） */
export function isAllKana(s: string): boolean {
  return s !== '' && [...s].every(isKana);
}

/** かなの拍数。小さい ャュョァィゥェォヮ は前の字と合わせて1拍、ッ・ン・ー は1拍。かな以外は数えない */
export function countMora(kana: string): number {
  let n = 0;
  for (const ch of toKatakana(kana)) if (isKatakana(ch) && !SMALL.has(ch)) n++;
  return n;
}

/**
 * 変換しないでそのまま打てる字か（かな・英数字・句読点・かっこ・空白・改行）。
 * 全角の英数字・記号も、半角と同じキーで打てるものとして扱う
 */
export function isDirectlyTypable(ch: string): boolean {
  return isKana(ch) || /^[\x20-\x7e\n\t　、。「-』〜・！-～]$/.test(ch);
}

// ---------- ローマ字 ----------

/** [最短, ヘボン式]。同じなら1つ */
type Spelling = string | [string, string];

const ROMAJI: Record<string, Spelling> = {
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o',
  カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko',
  サ: 'sa', シ: ['si', 'shi'], ス: 'su', セ: 'se', ソ: 'so',
  タ: 'ta', チ: ['ti', 'chi'], ツ: ['tu', 'tsu'], テ: 'te', ト: 'to',
  ナ: 'na', ニ: 'ni', ヌ: 'nu', ネ: 'ne', ノ: 'no',
  ハ: 'ha', ヒ: 'hi', フ: ['hu', 'fu'], ヘ: 'he', ホ: 'ho',
  マ: 'ma', ミ: 'mi', ム: 'mu', メ: 'me', モ: 'mo',
  ヤ: 'ya', ユ: 'yu', ヨ: 'yo',
  ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro',
  ワ: 'wa', ヰ: 'wyi', ヱ: 'wye', ヲ: 'wo',
  ガ: 'ga', ギ: 'gi', グ: 'gu', ゲ: 'ge', ゴ: 'go',
  ザ: 'za', ジ: ['zi', 'ji'], ズ: 'zu', ゼ: 'ze', ゾ: 'zo',
  ダ: 'da', ヂ: 'di', ヅ: 'du', デ: 'de', ド: 'do',
  バ: 'ba', ビ: 'bi', ブ: 'bu', ベ: 'be', ボ: 'bo',
  パ: 'pa', ピ: 'pi', プ: 'pu', ペ: 'pe', ポ: 'po',
  ヴ: 'vu',
  // 小さい字を単独で打つとき
  ァ: 'xa', ィ: 'xi', ゥ: 'xu', ェ: 'xe', ォ: 'xo',
  ャ: 'xya', ュ: 'xyu', ョ: 'xyo', ヮ: 'xwa', ヵ: 'xka', ヶ: 'xke', ッ: 'xtu',
  // 外来語の音など
  ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo', フュ: 'fyu',
  ティ: 'thi', ディ: 'dhi', テュ: 'thu', デュ: 'dhu', トゥ: 'twu', ドゥ: 'dwu',
  ウィ: 'wi', ウェ: 'we', ウォ: 'who', イェ: 'ye',
  ヴァ: 'va', ヴィ: 'vi', ヴェ: 've', ヴォ: 'vo', ヴュ: 'vyu',
  ツァ: 'tsa', ツィ: 'tsi', ツェ: 'tse', ツォ: 'tso',
  クァ: ['qa', 'kwa'], クィ: ['qi', 'kwi'], クェ: ['qe', 'kwe'], クォ: ['qo', 'kwo'], グァ: 'gwa',
};

// 拗音（きゃ・しゃ など）。子音の部分を [最短, ヘボン式] で
const YOON_HEADS: Record<string, Spelling> = {
  キ: 'ky', ギ: 'gy', ニ: 'ny', ヒ: 'hy', ビ: 'by', ピ: 'py', ミ: 'my', リ: 'ry', ヂ: 'dy',
  シ: ['sy', 'sh'], チ: ['ty', 'ch'], ジ: 'j',
};
const YOON_TAILS: Record<string, string> = { ャ: 'a', ュ: 'u', ョ: 'o', ェ: 'e' };
for (const [head, h] of Object.entries(YOON_HEADS)) {
  for (const [tail, v] of Object.entries(YOON_TAILS)) {
    ROMAJI[head + tail] ??= typeof h === 'string' ? h + v : [h[0] + v, h[1] + v];
  }
}

export type RomajiStyle = 'short' | 'hepburn';

const spell = (s: Spelling, style: RomajiStyle) => (typeof s === 'string' ? s : style === 'short' ? s[0] : s[1]);

interface RomajiUnit {
  /** 元のかな（1字か2字） */
  kana: string;
  /** ローマ字。かな以外の字は null */
  romaji: string | null;
}

/** カタカナ（の並び）をローマ字に分ける。2字で1つの音（きゃ・ふぁ など）はまとめる */
function romajiUnits(kana: string, style: RomajiStyle): RomajiUnit[] {
  const chars = [...kana];
  const out: RomajiUnit[] = [];
  for (let i = 0; i < chars.length; ) {
    const two = chars[i] + (chars[i + 1] ?? '');
    if (chars[i + 1] && ROMAJI[two]) {
      out.push({ kana: two, romaji: spell(ROMAJI[two], style) });
      i += 2;
      continue;
    }
    const ch = chars[i];
    const one = ROMAJI[ch];
    out.push({ kana: ch, romaji: one !== undefined ? spell(one, style) : ch === 'ン' ? 'nn' : ch === 'ー' ? '-' : null });
    i += 1;
  }
  return out;
}

/** っ で重ねられる子音（yya・wwa も打てる。nn は ん になるので重ねられない） */
const DOUBLABLE = /^[bcdfghjklmpqrstvwxyz]/;
/** ん を n だけで打てる、次の字の始まり（な行・や行・母音の前では nn にする） */
const AFTER_SINGLE_N = /^[bcdfghjklmpqrstvwxz]/;

/** ローマ字入力の打鍵数。kana はカタカナにしておく。かな以外の字は1打 */
export function romajiKeystrokes(kana: string, style: RomajiStyle): number {
  const units = romajiUnits(kana, style);
  let n = 0;
  units.forEach((u, i) => {
    const next = units[i + 1]?.romaji;
    if (u.kana === 'ッ' && next && DOUBLABLE.test(next)) n += 1;
    else if (u.kana === 'ン' && next && AFTER_SINGLE_N.test(next)) n += 1;
    else n += u.romaji === null ? 1 : u.romaji.length;
  });
  return n;
}

// ---------- かな入力・フリック入力 ----------

const DAKUTEN = '゙';
const HANDAKUTEN = '゚';

/** かな入力（JIS 配列）の打鍵数。濁点・半濁点はもう1打。小さい字はシフトを押すだけなので1打。かな以外は1打 */
export function kanaKeystrokes(kana: string): number {
  let n = 0;
  // NFD にすると、濁点・半濁点が別の文字（結合文字）に分かれる
  for (const ch of kana) n += ch.normalize('NFD').length;
  return n;
}

/** 「゛゜小」のキーを何回タップするか */
function flickModifierTaps(ch: string): number {
  const d = ch.normalize('NFD');
  if (d.length > 1) {
    // ぱ行は は→ば→ぱ、づ は つ→っ→づ、ゔ は う→ぅ→ゔ と切り替わる
    if (d[1] === HANDAKUTEN) return 2;
    if (d[1] === DAKUTEN && (d[0] === 'ツ' || d[0] === 'ウ')) return 2;
    return 1;
  }
  return SMALL.has(ch) || ch === 'ッ' || ch === 'ヵ' || ch === 'ヶ' ? 1 : 0;
}

/** フリック入力のタップ・フリックの回数。かな以外は1回 */
export function flickKeystrokes(kana: string): number {
  let n = 0;
  for (const ch of kana) n += 1 + (isKatakana(ch) ? flickModifierTaps(ch) : 0);
  return n;
}

export interface Keystrokes {
  romaji: Record<RomajiStyle, number>;
  kana: number;
  flick: number;
}

/** かな（とそのまま打てる字）の並びの打鍵数。ひらがなはカタカナにしてから数える */
export function keystrokes(text: string): Keystrokes {
  const kana = toKatakana(text);
  return {
    romaji: { short: romajiKeystrokes(kana, 'short'), hepburn: romajiKeystrokes(kana, 'hepburn') },
    kana: kanaKeystrokes(kana),
    flick: flickKeystrokes(kana),
  };
}
