import type { Locale } from '../data/portfolioData';

/** Order of the depth chambers. Must match scripts/nanobanana/scenes.json. */
export const CHAMBER_IDS = ['hero', 'experience', 'projects', 'skills', 'books', 'contact'] as const;
export type ChamberId = (typeof CHAMBER_IDS)[number];

/** Palette used for fog/accent (and for procedural plates if no layers were generated yet). */
export const CHAMBER_PALETTE: Record<ChamberId, { fog: string; accent: string }> = {
  hero: { fog: '#0d1024', accent: '#f3b670' },
  experience: { fog: '#0e1622', accent: '#7dd3fc' },
  projects: { fog: '#120d0a', accent: '#e9a85b' },
  skills: { fog: '#0b0a1a', accent: '#a78bfa' },
  books: { fog: '#0d0b16', accent: '#f0c27a' },
  contact: { fog: '#16101a', accent: '#ffb38a' },
};

type Strings = {
  strata: Record<ChamberId, string>;
  stratum: string;
  depth: string;
  descend: string;
  calibrating: string;
  liveWebgl: string;
  layersBy: string;
  backToSurface: string;
  intro: string;
  now: string;
  nowRole: string;
  facts: { value: string; label: string }[];
  liveRuntime: string;
  fps: string;
  firstPaint: string;
  domReady: string;
  response: string;
  watch: string;
  hideVideo: string;
  books18k: string;
  mailtoNote: string;
  menu: string;
  close: string;
  language: string;
  galleryHint: string;
};

export const STRINGS: Record<Locale, Strings> = {
  en: {
    strata: { hero: 'Sami Kazah', experience: 'Runtime', projects: 'Archive', skills: 'Engine', books: 'Scriptorium', contact: 'Horizon' },
    stratum: 'Stratum',
    depth: 'Depth',
    descend: 'Scroll to descend',
    calibrating: 'Calibrating depth',
    liveWebgl: 'Rendered live · WebGL',
    layersBy: 'Layers · Nano Banana 3',
    backToSurface: 'Back to the surface',
    intro:
      'Software & full-stack engineer building cloud ERP on AWS Frankfurt, and the author of three computer-science books read more than 18,000 times.',
    now: 'Now',
    nowRole: 'Software Engineer at cloudvibe GmbH · building shelforia.de',
    facts: [
      { value: '18k+', label: 'book downloads' },
      { value: '3', label: 'languages spoken' },
      { value: 'AWS', label: 'Frankfurt · DSGVO' },
    ],
    liveRuntime: 'Live runtime · this page',
    fps: 'Frame rate',
    firstPaint: 'First paint',
    domReady: 'DOM ready',
    response: 'Response',
    watch: 'Watch walkthrough',
    hideVideo: 'Close video',
    books18k: '18,000+ combined downloads',
    mailtoNote: 'Opens your email app with the message ready to send.',
    menu: 'Menu',
    close: 'Close',
    language: 'Language',
    galleryHint: 'Tap a photo to bring it forward',
  },
  de: {
    strata: { hero: 'Sami Kazah', experience: 'Laufzeit', projects: 'Archiv', skills: 'Antrieb', books: 'Skriptorium', contact: 'Horizont' },
    stratum: 'Schicht',
    depth: 'Tiefe',
    descend: 'Scrollen, um abzutauchen',
    calibrating: 'Tiefe wird kalibriert',
    liveWebgl: 'Live gerendert · WebGL',
    layersBy: 'Ebenen · Nano Banana 3',
    backToSurface: 'Zurück an die Oberfläche',
    intro:
      'Software- & Full-Stack-Entwickler für Cloud-ERP auf AWS Frankfurt und Autor von drei Informatik-Fachbüchern mit über 18.000 Downloads.',
    now: 'Aktuell',
    nowRole: 'Softwareentwickler bei der cloudvibe GmbH · entwickelt shelforia.de',
    facts: [
      { value: '18k+', label: 'Buch-Downloads' },
      { value: '3', label: 'Sprachen' },
      { value: 'AWS', label: 'Frankfurt · DSGVO' },
    ],
    liveRuntime: 'Live-Laufzeit · diese Seite',
    fps: 'Bildrate',
    firstPaint: 'Erster Paint',
    domReady: 'DOM bereit',
    response: 'Antwort',
    watch: 'Walkthrough ansehen',
    hideVideo: 'Video schließen',
    books18k: 'Über 18.000 Downloads insgesamt',
    mailtoNote: 'Öffnet Ihr E-Mail-Programm mit der fertigen Nachricht.',
    menu: 'Menü',
    close: 'Schließen',
    language: 'Sprache',
    galleryHint: 'Foto antippen, um es nach vorne zu holen',
  },
  ar: {
    strata: { hero: 'سامي قزح', experience: 'التشغيل', projects: 'الأرشيف', skills: 'المحرّك', books: 'المخطوطات', contact: 'الأفق' },
    stratum: 'الطبقة',
    depth: 'العمق',
    descend: 'مرّر للغوص',
    calibrating: 'جارٍ معايرة العمق',
    liveWebgl: 'عرض حي · WebGL',
    layersBy: 'الطبقات · Nano Banana 3',
    backToSurface: 'العودة إلى السطح',
    intro:
      'مهندس برمجيات ومطوّر Full-Stack يبني أنظمة ERP سحابية على AWS فرانكفورت، ومؤلف ثلاثة كتب في علوم الحاسوب بأكثر من 18,000 تحميل.',
    now: 'حالياً',
    nowRole: 'مهندس برمجيات في cloudvibe GmbH · تطوير shelforia.de',
    facts: [
      { value: '18k+', label: 'تحميل للكتب' },
      { value: '3', label: 'لغات' },
      { value: 'AWS', label: 'فرانكفورت · DSGVO' },
    ],
    liveRuntime: 'أداء حي · هذه الصفحة',
    fps: 'معدل الإطارات',
    firstPaint: 'أول رسم',
    domReady: 'جاهزية الصفحة',
    response: 'الاستجابة',
    watch: 'مشاهدة العرض',
    hideVideo: 'إغلاق الفيديو',
    books18k: 'أكثر من 18,000 تحميل',
    mailtoNote: 'يفتح تطبيق البريد لديك والرسالة جاهزة للإرسال.',
    menu: 'القائمة',
    close: 'إغلاق',
    language: 'اللغة',
    galleryHint: 'اضغط على صورة لإبرازها',
  },
};
