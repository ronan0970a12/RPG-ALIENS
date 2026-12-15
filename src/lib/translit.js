// Transliteração fonética do nome para outros alfabetos (aproximação para nomes em português).
// O jogador sempre pode corrigir à mão no campo do cartão.

export const LANGS = [
  { id: 'none', label: 'Nenhum (esconder)', dir: 'ltr', font: 'sans-serif' },
  { id: 'ja', label: 'Japonês (katakana)', dir: 'ltr', font: '"Noto Sans JP", sans-serif' },
  { id: 'ko', label: 'Coreano', dir: 'ltr', font: '"Noto Sans KR", sans-serif' },
  { id: 'zh', label: 'Chinês', dir: 'ltr', font: '"Noto Sans SC", sans-serif' },
  { id: 'ru', label: 'Russo', dir: 'ltr', font: 'sans-serif' },
  { id: 'ar', label: 'Árabe', dir: 'rtl', font: '"Noto Sans Arabic", sans-serif' },
  { id: 'el', label: 'Grego', dir: 'ltr', font: 'sans-serif' },
];

const VOWELS = 'aeiou';
const isV = (c) => c !== undefined && VOWELS.includes(c);

/** Normaliza e converte dígrafos em marcadores: C=ch, S=sh/x, N=ng, Y/W=semivogais */
export function prepare(word) {
  let s = String(word)
    .toLowerCase()
    .replace(/ç/g, 's')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '');
  s = s
    .replace(/qu(?=[ei])/g, 'k')
    .replace(/q/g, 'k')
    .replace(/ch/g, 'C')
    .replace(/sh/g, 'S')
    .replace(/x/g, 'S')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/ck/g, 'k')
    .replace(/lh/g, 'lY')
    .replace(/nh/g, 'nY')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/g(?=[ei])/g, 'j')
    .replace(/ng(?![aeiou])/g, 'N')
    .replace(/([a-z])\1+/g, '$1'); // consoantes/vogais dobradas viram uma só
  // y e w viram semivogal quando seguidos de vogal; senão viram vogal
  s = s.replace(/y(?=[aeiou])/g, 'Y').replace(/y/g, 'i').replace(/w(?=[aeiou])/g, 'W').replace(/w/g, 'u');
  return s;
}

/** Divide em sílabas {on, gl, v}: onset, semivogal, vogal ('' = consoante solta) */
export function syllabify(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (isV(ch)) {
      out.push({ on: '', gl: '', v: ch });
      i++;
      continue;
    }
    let on = ch;
    let gl = '';
    i++;
    if (on === 'Y' || on === 'W') {
      gl = on;
      on = '';
    } else if ((s[i] === 'Y' || s[i] === 'W') && isV(s[i + 1])) {
      gl = s[i];
      i++;
    }
    if (isV(s[i])) {
      out.push({ on, gl, v: s[i] });
      i++;
    } else {
      out.push({ on, gl, v: '' });
    }
  }
  return out;
}

const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1) : w);

// ---------------- Japonês (katakana) ----------------
const KANA = {
  '': ['ア', 'イ', 'ウ', 'エ', 'オ'],
  k: ['カ', 'キ', 'ク', 'ケ', 'コ'],
  s: ['サ', 'シ', 'ス', 'セ', 'ソ'],
  t: ['タ', 'ティ', 'トゥ', 'テ', 'ト'],
  n: ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'],
  h: ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'],
  m: ['マ', 'ミ', 'ム', 'メ', 'モ'],
  r: ['ラ', 'リ', 'ル', 'レ', 'ロ'],
  g: ['ガ', 'ギ', 'グ', 'ゲ', 'ゴ'],
  z: ['ザ', 'ジ', 'ズ', 'ゼ', 'ゾ'],
  d: ['ダ', 'ディ', 'ドゥ', 'デ', 'ド'],
  b: ['バ', 'ビ', 'ブ', 'ベ', 'ボ'],
  p: ['パ', 'ピ', 'プ', 'ペ', 'ポ'],
  f: ['ファ', 'フィ', 'フ', 'フェ', 'フォ'],
  j: ['ジャ', 'ジ', 'ジュ', 'ジェ', 'ジョ'],
  v: ['ヴァ', 'ヴィ', 'ヴ', 'ヴェ', 'ヴォ'],
  S: ['シャ', 'シ', 'シュ', 'シェ', 'ショ'],
  C: ['チャ', 'チ', 'チュ', 'チェ', 'チョ'],
  Y: ['ヤ', 'イ', 'ユ', 'イェ', 'ヨ'],
  W: ['ワ', 'ウィ', 'ウ', 'ウェ', 'ウォ'],
  kY: ['キャ', 'キィ', 'キュ', 'キェ', 'キョ'],
  gY: ['ギャ', 'ギィ', 'ギュ', 'ギェ', 'ギョ'],
  nY: ['ニャ', 'ニィ', 'ニュ', 'ニェ', 'ニョ'],
  hY: ['ヒャ', 'ヒィ', 'ヒュ', 'ヒェ', 'ヒョ'],
  mY: ['ミャ', 'ミィ', 'ミュ', 'ミェ', 'ミョ'],
  rY: ['リャ', 'リィ', 'リュ', 'リェ', 'リョ'],
  pY: ['ピャ', 'ピィ', 'ピュ', 'ピェ', 'ピョ'],
  bY: ['ビャ', 'ビィ', 'ビュ', 'ビェ', 'ビョ'],
  kW: ['クァ', 'クィ', 'ク', 'クェ', 'クォ'],
  gW: ['グァ', 'グィ', 'グ', 'グェ', 'グォ'],
};

function kana(on, gl, v) {
  const vi = 'aiueo'.indexOf(v);
  if (on === 'l') on = 'r';
  const key = gl ? on + gl : on;
  const row = KANA[key] || KANA[on] || KANA[''];
  return row[vi];
}

function toJa(word) {
  const syl = syllabify(prepare(word));
  let out = '';
  syl.forEach((sy, idx) => {
    if (sy.v) {
      out += kana(sy.on, sy.gl, sy.v);
      return;
    }
    const on = sy.on === 'l' ? 'r' : sy.on;
    if (on === 'n' || on === 'N') out += 'ン';
    else if (on === 'm') out += ['b', 'p', 'm'].includes(syl[idx + 1]?.on) ? 'ン' : 'ム';
    else {
      const vowel = on === 't' || on === 'd' ? 'o' : on === 'C' || on === 'S' || on === 'j' ? 'i' : 'u';
      out += kana(on, '', vowel);
    }
  });
  return out;
}

// ---------------- Coreano (hangul) ----------------
const KO_ON = { k: 15, g: 0, n: 2, d: 3, t: 16, l: 5, r: 5, m: 6, b: 7, p: 17, s: 9, S: 9, z: 12, j: 12, C: 14, h: 18, f: 17, v: 7, '': 11 };
const KO_V = {
  plain: { a: 0, e: 5, i: 20, o: 8, u: 13 },
  Y: { a: 2, e: 7, i: 20, o: 12, u: 17 },
  W: { a: 9, e: 15, i: 16, o: 14, u: 13 },
};
const KO_T = { n: 4, N: 21, m: 16, l: 8, r: 8 };
const hangul = (L, V, T = 0) => String.fromCharCode(0xac00 + (L * 21 + V) * 28 + T);

function toKo(word) {
  const syl = syllabify(prepare(word));
  const out = []; // {L,V,T}
  for (const sy of syl) {
    const L = KO_ON[sy.on] ?? 11;
    if (sy.v) {
      const g = sy.on === 'S' && !sy.gl ? 'Y' : sy.gl;
      const V = (KO_V[g] || KO_V.plain)[sy.v];
      out.push({ L, V, T: 0 });
      continue;
    }
    const prev = out[out.length - 1];
    if (prev && prev.T === 0 && KO_T[sy.on] !== undefined) {
      prev.T = KO_T[sy.on];
      continue;
    }
    if (sy.on === 'N') {
      out.push({ L: 11, V: 18, T: 21 });
      continue;
    }
    const V = sy.on === 'C' || sy.on === 'S' || sy.on === 'j' ? 20 : 18;
    out.push({ L, V, T: 0 });
  }
  return out.map((s) => hangul(s.L, s.V, s.T)).join('');
}

// ---------------- Chinês (caractere por sílaba) ----------------
const ZH = {
  ba: '巴', be: '贝', bi: '比', bo: '博', bu: '布',
  ca: '卡', ce: '塞', ci: '西', co: '科', cu: '库',
  da: '达', de: '德', di: '迪', do: '多', du: '杜',
  fa: '法', fe: '费', fi: '菲', fo: '福', fu: '夫',
  ga: '加', ge: '格', gi: '吉', go: '戈', gu: '古',
  ha: '哈', he: '赫', hi: '希', ho: '霍', hu: '胡',
  ja: '贾', je: '热', ji: '吉', jo: '乔', ju: '朱',
  ka: '卡', ke: '克', ki: '基', ko: '科', ku: '库',
  la: '拉', le: '勒', li: '利', lo: '洛', lu: '卢',
  ma: '玛', me: '梅', mi: '米', mo: '莫', mu: '穆',
  na: '纳', ne: '内', ni: '尼', no: '诺', nu: '努',
  pa: '帕', pe: '佩', pi: '皮', po: '波', pu: '普',
  ra: '拉', re: '雷', ri: '里', ro: '罗', ru: '鲁',
  sa: '萨', se: '塞', si: '西', so: '索', su: '苏',
  ta: '塔', te: '特', ti: '蒂', to: '托', tu: '图',
  va: '瓦', ve: '韦', vi: '维', vo: '沃', vu: '武',
  wa: '瓦', we: '韦', wi: '威', wo: '沃', wu: '伍',
  xa: '沙', xe: '谢', xi: '希', xo: '肖', xu: '许',
  za: '扎', ze: '泽', zi: '齐', zo: '佐', zu: '祖',
  ya: '亚', ye: '耶', yi: '伊', yo: '约', yu: '尤',
  a: '阿', e: '埃', i: '伊', o: '奥', u: '乌',
};
const ZH_BARE = {
  b: '布', c: '克', d: '德', f: '夫', g: '格', h: '赫', j: '吉', k: '克', l: '尔', m: '姆',
  n: '恩', N: '恩', p: '普', r: '尔', s: '斯', t: '特', v: '夫', w: '夫', z: '兹',
};

function toZh(word) {
  const syl = syllabify(prepare(word));
  return syl
    .map((sy) => {
      let on = sy.on === 'S' ? 'x' : sy.on === 'C' ? 'c' : sy.on;
      if (sy.on === '' && sy.gl === 'Y') on = 'y';
      else if (sy.on === '' && sy.gl === 'W') on = 'w';
      if (!sy.v) return ZH_BARE[sy.on === 'S' ? 'z' : sy.on === 'C' ? 'c' : sy.on] || ZH_BARE[on] || '';
      return ZH[on + sy.v] || ZH[sy.v] || '';
    })
    .join('');
}

// ---------------- Russo (cirílico) ----------------
const RU_C = { b: 'б', d: 'д', f: 'ф', g: 'г', h: 'х', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', p: 'п', r: 'р', s: 'с', t: 'т', v: 'в', z: 'з', C: 'ч', S: 'ш', N: 'нг', Y: 'й', W: 'в' };
const RU_V = { a: 'а', e: 'е', i: 'и', o: 'о', u: 'у' };
function toRu(word) {
  const s = prepare(word);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (isV(c)) out += i === 0 && c === 'e' ? 'э' : RU_V[c];
    else if (c === 'Y' && isV(s[i + 1])) {
      const map = { a: 'я', e: 'е', i: 'и', o: 'ё', u: 'ю' };
      out += map[s[i + 1]];
      i++;
    } else out += RU_C[c] ?? '';
  }
  return cap(out);
}

// ---------------- Grego ----------------
const EL_C = { b: 'μπ', d: 'ντ', f: 'φ', g: 'γκ', h: 'χ', j: 'τζ', k: 'κ', l: 'λ', m: 'μ', n: 'ν', p: 'π', r: 'ρ', s: 'σ', t: 'τ', v: 'β', z: 'ζ', C: 'τσ', S: 'σ', N: 'γγ', Y: 'γι', W: 'β' };
const EL_V = { a: 'α', e: 'ε', i: 'ι', o: 'ο', u: 'ου' };
function toEl(word) {
  const s = prepare(word);
  let out = '';
  for (const c of s) out += isV(c) ? EL_V[c] : EL_C[c] ?? '';
  out = out.replace(/σ$/, 'ς');
  return cap(out);
}

// ---------------- Árabe ----------------
const AR_C = { b: 'ب', d: 'د', f: 'ف', g: 'غ', h: 'ه', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', p: 'ب', r: 'ر', s: 'س', t: 'ت', v: 'ف', z: 'ز', C: 'تش', S: 'ش', N: 'نغ', Y: 'ي', W: 'و' };
function toAr(word) {
  const s = prepare(word);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (isV(c)) {
      if (i === 0) out += c === 'a' || c === 'e' ? 'ا' : c === 'i' ? 'إي' : 'او';
      else out += c === 'a' ? 'ا' : c === 'e' || c === 'i' ? 'ي' : 'و';
    } else out += AR_C[c] ?? '';
  }
  return out;
}

const CONVERTERS = { ja: toJa, ko: toKo, zh: toZh, ru: toRu, ar: toAr, el: toEl };

/** Transliterates a full name (words separated by space) into the chosen language. */
export function transliterate(name, lang) {
  const fn = CONVERTERS[lang];
  if (!fn) return '';
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  const sep = lang === 'ja' ? '・' : ' ';
  return words.map(fn).filter(Boolean).join(sep);
}

export const langInfo = (id) => LANGS.find((l) => l.id === id) || LANGS[0];
