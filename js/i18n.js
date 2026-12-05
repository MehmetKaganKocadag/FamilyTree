// Tiny i18n: t('key', { vars }) looks the key up in the current language.
// Entries are strings with {var} placeholders, or functions when grammar needs more
// than substitution (Turkish suffixes such as Ayşe'nin / Ahmet'in).

const KEY = 'family-tree:lang';
export const LANGS = { en: 'English', tr: 'Türkçe' };

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGS[saved]) return saved;
  } catch { /* storage unavailable */ }
  return (navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

let lang = detect();
export const getLang = () => lang;
export const locale = () => (lang === 'tr' ? 'tr-TR' : 'en-GB');

export function setLang(next) {
  if (!LANGS[next]) return;
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* fine */ }
  applyStatic();
}

export function t(key, vars = {}) {
  const e = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (typeof e === 'function') return e(vars);
  return e.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

/** Translates static markup: data-i18n (text), data-i18n-title / -placeholder / -aria-label (attributes). */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  document.title = t('app.title');
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const attr of ['title', 'placeholder', 'aria-label']) {
    for (const el of root.querySelectorAll(`[data-i18n-${attr}]`)) el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`)));
  }
}

// ---------- Turkish grammar helpers ----------
const VOWELS = 'aıoueiöü';
// A final consonant+y (Emily, Mary) is pronounced as a vowel "i"; Altay / Kutay keep a real y.
const lower = (s) => String(s).trim().toLocaleLowerCase('tr').replace(/([^aıoueiöü])y$/, '$1i');
const lastVowel = (s) => [...lower(s)].reverse().find((c) => VOWELS.includes(c));
/** Four-way vowel harmony (ı/i/u/ü) after the word's last vowel. */
export const harmony4 = (s) => ({ a: 'ı', ı: 'ı', o: 'u', u: 'u', e: 'i', i: 'i', ö: 'ü', ü: 'ü' })[lastVowel(s)] || 'i';
const endsInVowel = (s) => VOWELS.includes(lower(s).slice(-1));

/** Genitive of a proper name: Ahmet → Ahmet'in, Ayşe → Ayşe'nin, Mühürdar Kaya → Mühürdar Kaya'nın. */
export function gen(name) {
  const w = String(name).trim();
  return `${w}'${endsInVowel(w) ? 'n' : ''}${harmony4(w)}n`;
}

/** Genitive of a possessed noun (always ends in a vowel): kardeşi → kardeşinin, amcası → amcasının. */
export const genWord = (w) => `${w}n${harmony4(w)}n`;

// ---------- dictionaries ----------
const en = {
  'app.title': 'Family Tree',
  'search.placeholder': 'Search people…',
  'search.none': 'No one found',
  'gen.up': 'Ancestors',
  'gen.up.title': 'How many generations of ancestors to show',
  'gen.down': 'Descendants',
  'gen.down.title': 'How many generations of descendants to show',
  'add.person': '+ Add person',
  'menu.more': 'More options',
  'menu.export': 'Export backup (.json)',
  'menu.import': 'Import backup…',
  'menu.sample': 'Load sample family',
  'menu.clear': 'Delete everything',
  'menu.lang': '🌐 Türkçe',
  'empty.title': 'Start your family tree',
  'empty.text': 'Add yourself (or anyone) first, then add parents, partners, children and siblings from their card.',
  'empty.add': 'Add the first person',
  'empty.sample': 'Try a sample family',
  'zoom.in': 'Zoom in',
  'zoom.out': 'Zoom out',
  'zoom.center': 'Center on focus person',
  'zoom.fit': 'Fit to screen',
  'legend.married': 'Married',
  'legend.divorced': 'Divorced',
  'legend.dup': 'Same person shown twice',
  'panel.label': 'Person details',

  'save.failed': 'Could not save: {msg}',
  'db.failed': 'Could not open the browser database — changes will not be saved.',
  'added.outside': 'Added — they are outside the current view. Use search to find them.',
  'replace': 'Replace',
  'sample.confirm': 'Replace everyone in your tree with the sample family? Export a backup first if you want to keep your data.',
  'import.bad': 'This file does not look like a family tree export.',
  'import.confirm': 'Replace your current tree ({current} people) with the {count} people in this file?',
  'import.done': 'Imported {count} people.',
  'import.failed': 'Import failed: {msg}',
  'clear.confirm': "Delete all {count} people from this browser? This can't be undone — export a backup first if unsure.",

  'card.dup': '{name} — also shown elsewhere in this view',
  'card.moreUp': 'Show more ancestors',
  'card.moreDown': 'Show their family',

  'unnamed': 'Unnamed',
  'life.born': 'b. {y}',
  'life.died': 'd. {y}',
  'deceased': 'Deceased',
  'image.bad': 'That file could not be read as an image.',
  'and': 'and',

  'age.died': 'Died aged {age}',
  'age.years': '{age} years old',
  'rel.focus': 'The tree is centred on this person',
  'rel.is': ({ a }) => ` is ${a}'s `,
  'rel.none': 'No known relation to {name}',
  'close': 'Close',
  'close.details': 'Close details',
  'center.here': 'Center tree here',
  'edit': 'Edit',
  'fact.born': 'Born',
  'fact.died': 'Died',
  'date.unknown': 'Date unknown',
  'fact.gender': 'Gender',
  'gender.none': 'Prefer not to say',
  'gender.female': 'Female',
  'gender.male': 'Male',
  'gender.other': 'Other',
  'hobbies': 'Hobbies & interests',
  'story': 'Story',
  'sec.parents': 'Parents',
  'sec.partners': 'Partners',
  'sec.siblings': 'Siblings',
  'sec.children': 'Children',
  'remove': 'Remove',
  'remove.rel': 'Remove this relationship',
  'status.label': 'Relationship status',
  'status.married': 'Married',
  'status.partner': 'Partners',
  'status.divorced': 'Divorced',
  'coparent': 'Co-parent',
  'halfSibling': 'Half-sibling',
  'confirm.removeParent': ({ parent, child }) => `Remove ${parent} as a parent of ${child}? Both people stay in the tree.`,
  'confirm.removeUnion': ({ a, b }) => `Remove the partnership between ${a} and ${b}? Their children stay linked to both.`,
  'confirm.removeChild': ({ parent, child }) => `Remove ${child} as a child of ${parent}? Both people stay in the tree.`,
  'confirm.delete': "Delete {name}? Their photo, details and relationships will be removed. This can't be undone.",
  'noFamily': 'No family connections yet.',
  'addFamily': 'Add family',
  'rel.parent': 'Parent',
  'rel.partner': 'Partner',
  'rel.child': 'Child',
  'rel.sibling': 'Sibling',
  'addNew.parent': 'Add a new parent',
  'addNew.partner': 'Add a new partner',
  'addNew.child': 'Add a new child',
  'addNew.sibling': 'Add a new sibling',
  'hasTwoParents': 'Already has two parents',
  'needParent': 'Add a parent first — siblings are linked through shared parents',
  'connectExisting': 'Connect to someone already in the tree…',
  'deletePerson': 'Delete person',
  'stats': 'Statistics',
  'stat.siblings': 'Siblings',
  'stat.cousins1': 'First cousins',
  'stat.cousins2': 'Second cousins',
  'stat.half': '{n} half',
  'stat.hint': 'Counts only people recorded in the tree. Tap a number to see who.',

  'confirm.title': 'Are you sure?',
  'cancel': 'Cancel',
  'delete': 'Delete',
  'ph.born': 'e.g. 1952 or 1952-06-14',
  'ph.place': 'City, country',
  'ph.died': 'e.g. 2010',
  'ph.hobbies': 'Gardening, chess, football',
  'ph.bio': 'Memories, stories, anything worth remembering…',
  'photo.change': 'Change photo',
  'photo.upload': 'Upload photo',
  'otherParent.unknown': 'Unknown / not recorded',
  'otherParent': 'Other parent (besides {name})',
  'relationship': 'Relationship',
  'partnerOf': 'Partner of {name}',
  'title.edit': 'Edit {name}',
  'title.add': 'Add a person',
  'title.add.parent': 'Add a parent of {name}',
  'title.add.partner': 'Add a partner of {name}',
  'title.add.child': 'Add a child of {name}',
  'title.add.sibling': 'Add a sibling of {name}',
  'f.first': 'First name',
  'f.last': 'Last name',
  'f.born': 'Born',
  'f.place': 'Birthplace',
  'f.gender': 'Gender',
  'f.job': 'Occupation',
  'f.deceased': 'Deceased',
  'f.died': 'Died',
  'f.hobbies': 'Hobbies & interests',
  'f.hobbies.hint': 'Separate with commas',
  'f.bio': 'Story / notes',
  'save': 'Save changes',
  'addPerson': 'Add person',
  'name.required': 'Please enter a name.',
  'link.title': 'Connect {name} to someone',
  'link.who': ({ name }) => `Who is ${name}'s…`,
  'link.status': 'Status',
  'link.search': 'Search by name…',
  'link.connect': 'Connect',
  'link.noMatch': 'No matches',
  'link.note': ({ who, anchor, rels }) => `Note: ${who} is already ${anchor}'s ${rels}. That's fine — the tree supports this. Shared ancestors are drawn once, and any repeat appearance is shown with a dashed ↺ link.`,
  'link.will': ({ who, anchor, rel }) => `${who} will be added as ${anchor}'s ${rel}.`,
  'opt.parent': 'Parent',
  'opt.partner': 'Partner',
  'opt.child': 'Child',
  'opt.sibling': 'Sibling',
  'word.parent': 'parent',
  'word.partner': 'partner',
  'word.child': 'child',
  'word.sibling': 'sibling',

  'err.notFound': 'Person not found.',
  'err.selfParent': "A person can't be their own parent.",
  'err.alreadyParent': ({ p, c }) => `${p} is already a parent of ${c}.`,
  'err.twoParents': ({ c }) => `${c} already has two parents recorded.`,
  'err.loop': ({ p, c }) => `That would create a loop: ${p} is a descendant of ${c}.`,
  'err.pickOther': 'Pick someone other than the person themselves.',
  'err.alreadyPartners': 'They are already linked as partners.',
  'err.sibNeedsParent': ({ a }) => `Add a parent for ${a} first — siblings are connected through shared parents.`,
  'err.candHasParents': ({ c }) => `${c} already has parents recorded. Link them through the parents instead.`,
  'err.unknownRel': 'Unknown relationship.',
};

const tr = {
  'app.title': 'Soy Ağacı',
  'search.placeholder': 'Kişi ara…',
  'search.none': 'Kimse bulunamadı',
  'gen.up': 'Üst kuşak',
  'gen.up.title': 'Kaç kuşak ata gösterilsin',
  'gen.down': 'Alt kuşak',
  'gen.down.title': 'Kaç kuşak torun gösterilsin',
  'add.person': '+ Kişi ekle',
  'menu.more': 'Diğer seçenekler',
  'menu.export': 'Yedeği dışa aktar (.json)',
  'menu.import': 'Yedeği içe aktar…',
  'menu.sample': 'Örnek aileyi yükle',
  'menu.clear': 'Her şeyi sil',
  'menu.lang': '🌐 English',
  'empty.title': 'Soy ağacını oluşturmaya başla',
  'empty.text': 'Önce kendini (ya da herhangi birini) ekle; sonra kartından anne-baba, eş, çocuk ve kardeş ekle.',
  'empty.add': 'İlk kişiyi ekle',
  'empty.sample': 'Örnek bir aileye göz at',
  'zoom.in': 'Yakınlaştır',
  'zoom.out': 'Uzaklaştır',
  'zoom.center': 'Odaktaki kişiye ortala',
  'zoom.fit': 'Ekrana sığdır',
  'legend.married': 'Evli',
  'legend.divorced': 'Boşanmış',
  'legend.dup': 'Aynı kişi iki kez gösteriliyor',
  'panel.label': 'Kişi ayrıntıları',

  'save.failed': 'Kaydedilemedi: {msg}',
  'db.failed': 'Tarayıcı veritabanı açılamadı — değişiklikler kaydedilmeyecek.',
  'added.outside': 'Eklendi — şu anki görünümün dışında. Bulmak için aramayı kullan.',
  'replace': 'Değiştir',
  'sample.confirm': 'Ağacındaki herkes örnek aileyle değiştirilsin mi? Verilerini saklamak istiyorsan önce yedek al.',
  'import.bad': 'Bu dosya bir soy ağacı yedeğine benzemiyor.',
  'import.confirm': 'Mevcut ağacın ({current} kişi) bu dosyadaki {count} kişiyle değiştirilsin mi?',
  'import.done': '{count} kişi içe aktarıldı.',
  'import.failed': 'İçe aktarılamadı: {msg}',
  'clear.confirm': 'Bu tarayıcıdaki {count} kişinin tamamı silinsin mi? Bu işlem geri alınamaz — emin değilsen önce yedek al.',

  'card.dup': '{name} — bu görünümde başka bir yerde de var',
  'card.moreUp': 'Daha fazla ata göster',
  'card.moreDown': 'Ailesini göster',

  'unnamed': 'İsimsiz',
  'life.born': 'd. {y}',
  'life.died': 'ö. {y}',
  'deceased': 'Vefat etti',
  'image.bad': 'Bu dosya resim olarak okunamadı.',
  'and': 've',

  'age.died': '{age} yaşında vefat etti',
  'age.years': '{age} yaşında',
  'rel.focus': 'Ağaç bu kişiye odaklı',
  'rel.is': ({ a }) => `, ${gen(a)} `,
  'rel.none': '{name} ile bilinen bir akrabalığı yok',
  'close': 'Kapat',
  'close.details': 'Ayrıntıları kapat',
  'center.here': 'Ağacı buraya odakla',
  'edit': 'Düzenle',
  'fact.born': 'Doğum',
  'fact.died': 'Ölüm',
  'date.unknown': 'Tarih bilinmiyor',
  'fact.gender': 'Cinsiyet',
  'gender.none': 'Belirtilmemiş',
  'gender.female': 'Kadın',
  'gender.male': 'Erkek',
  'gender.other': 'Diğer',
  'hobbies': 'Hobiler ve ilgi alanları',
  'story': 'Hikâyesi',
  'sec.parents': 'Anne-baba',
  'sec.partners': 'Eşler',
  'sec.siblings': 'Kardeşler',
  'sec.children': 'Çocuklar',
  'remove': 'Kaldır',
  'remove.rel': 'Bu bağı kaldır',
  'status.label': 'İlişki durumu',
  'status.married': 'Evli',
  'status.partner': 'Partner',
  'status.divorced': 'Boşanmış',
  'coparent': 'Ortak ebeveyn',
  'halfSibling': 'Üvey kardeş',
  'confirm.removeParent': ({ parent, child }) => `${parent}, ${gen(child)} ebeveynlerinden çıkarılsın mı? İkisi de ağaçta kalır.`,
  'confirm.removeUnion': ({ a, b }) => `${a} ile ${b} arasındaki birliktelik kaldırılsın mı? Çocukları ikisine de bağlı kalır.`,
  'confirm.removeChild': ({ parent, child }) => `${child}, ${gen(parent)} çocuklarından çıkarılsın mı? İkisi de ağaçta kalır.`,
  'confirm.delete': '{name} silinsin mi? Fotoğrafı, bilgileri ve bağları kaldırılacak. Bu işlem geri alınamaz.',
  'noFamily': 'Henüz aile bağlantısı yok.',
  'addFamily': 'Aile ekle',
  'rel.parent': 'Anne/Baba',
  'rel.partner': 'Eş',
  'rel.child': 'Çocuk',
  'rel.sibling': 'Kardeş',
  'addNew.parent': 'Yeni anne/baba ekle',
  'addNew.partner': 'Yeni eş ekle',
  'addNew.child': 'Yeni çocuk ekle',
  'addNew.sibling': 'Yeni kardeş ekle',
  'hasTwoParents': 'Zaten iki ebeveyni var',
  'needParent': 'Önce bir ebeveyn ekle — kardeşler ortak ebeveyn üzerinden bağlanır',
  'connectExisting': 'Ağaçta zaten olan biriyle bağla…',
  'deletePerson': 'Kişiyi sil',
  'stats': 'İstatistikler',
  'stat.siblings': 'Kardeş',
  'stat.cousins1': 'Kuzen',
  'stat.cousins2': '2. dereceden kuzen',
  'stat.half': '{n} üvey',
  'stat.hint': 'Sadece ağaçta kayıtlı kişiler sayılır. Kimler olduğunu görmek için sayıya dokun.',

  'confirm.title': 'Emin misin?',
  'cancel': 'Vazgeç',
  'delete': 'Sil',
  'ph.born': 'ör. 1952 veya 1952-06-14',
  'ph.place': 'Şehir, ülke',
  'ph.died': 'ör. 2010',
  'ph.hobbies': 'Bahçecilik, satranç, futbol',
  'ph.bio': 'Anılar, hikâyeler, hatırlanmaya değer her şey…',
  'photo.change': 'Fotoğrafı değiştir',
  'photo.upload': 'Fotoğraf yükle',
  'otherParent.unknown': 'Bilinmiyor / kayıtlı değil',
  'otherParent': 'Diğer ebeveyn ({name} dışında)',
  'relationship': 'İlişki',
  'partnerOf': ({ name }) => `${gen(name)} eşi`,
  'title.edit': ({ name }) => `${gen(name)} bilgilerini düzenle`,
  'title.add': 'Kişi ekle',
  'title.add.parent': ({ name }) => `${gen(name)} annesini/babasını ekle`,
  'title.add.partner': ({ name }) => `${gen(name)} eşini ekle`,
  'title.add.child': ({ name }) => `${gen(name)} çocuğunu ekle`,
  'title.add.sibling': ({ name }) => `${gen(name)} kardeşini ekle`,
  'f.first': 'Ad',
  'f.last': 'Soyad',
  'f.born': 'Doğum',
  'f.place': 'Doğum yeri',
  'f.gender': 'Cinsiyet',
  'f.job': 'Meslek',
  'f.deceased': 'Vefat etti',
  'f.died': 'Ölüm',
  'f.hobbies': 'Hobiler ve ilgi alanları',
  'f.hobbies.hint': 'Virgülle ayır',
  'f.bio': 'Hikâye / notlar',
  'save': 'Değişiklikleri kaydet',
  'addPerson': 'Kişiyi ekle',
  'name.required': 'Lütfen bir isim gir.',
  'link.title': '{name} için bağlantı kur',
  'link.who': ({ name }) => `Seçilen kişi ${gen(name)} nesi?`,
  'link.status': 'Durum',
  'link.search': 'İsimle ara…',
  'link.connect': 'Bağla',
  'link.noMatch': 'Eşleşme yok',
  'link.note': ({ who, anchor, rels }) => `Not: ${who} zaten ${gen(anchor)} ${rels}. Sorun değil — ağaç bunu destekler. Ortak atalar bir kez çizilir, tekrar görünen kişiler kesikli ↺ çizgiyle gösterilir.`,
  'link.will': ({ who, anchor, rel }) => `${who}, ${gen(anchor)} ${rel} olarak eklenecek.`,
  'opt.parent': 'Annesi / babası',
  'opt.partner': 'Eşi',
  'opt.child': 'Çocuğu',
  'opt.sibling': 'Kardeşi',
  'word.parent': 'annesi/babası',
  'word.partner': 'eşi',
  'word.child': 'çocuğu',
  'word.sibling': 'kardeşi',

  'err.notFound': 'Kişi bulunamadı.',
  'err.selfParent': 'Kimse kendi ebeveyni olamaz.',
  'err.alreadyParent': ({ p, c }) => `${p} zaten ${gen(c)} ebeveyni.`,
  'err.twoParents': ({ c }) => `${gen(c)} zaten iki ebeveyni kayıtlı.`,
  'err.loop': ({ p, c }) => `Bu bir döngü oluşturur: ${p}, ${gen(c)} soyundan geliyor.`,
  'err.pickOther': 'Kişinin kendisinden başka birini seç.',
  'err.alreadyPartners': 'Bu iki kişi zaten eş olarak bağlı.',
  'err.sibNeedsParent': ({ a }) => `Önce ${gen(a)} annesini ya da babasını ekle — kardeşler ortak ebeveyn üzerinden bağlanır.`,
  'err.candHasParents': ({ c }) => `${gen(c)} zaten kayıtlı ebeveynleri var. Bunun yerine ebeveynler üzerinden bağla.`,
  'err.unknownRel': 'Bilinmeyen ilişki türü.',
};

const DICT = { en, tr };
