/** Order of the depth chambers. Must match scripts/nanobanana/scenes.json and the page's section order. */
export const CHAMBER_IDS = ['hero', 'experience', 'architecture', 'projects', 'skills', 'books', 'credentials', 'contact'] as const;
export type ChamberId = (typeof CHAMBER_IDS)[number];

/** Fog / accent per chamber (also used for procedural plates if no layers were generated yet). */
export const CHAMBER_PALETTE: Record<ChamberId, { fog: string; accent: string }> = {
  hero: { fog: '#0a0d1c', accent: '#6366f1' },
  experience: { fog: '#0b1220', accent: '#38bdf8' },
  architecture: { fog: '#090d1a', accent: '#38bdf8' },
  projects: { fog: '#0b0d1a', accent: '#6366f1' },
  skills: { fog: '#07131a', accent: '#10b981' },
  books: { fog: '#0d0b16', accent: '#f0c27a' },
  credentials: { fog: '#0c1424', accent: '#38bdf8' },
  contact: { fog: '#0a1020', accent: '#818cf8' },
};

/** Small labels the original copy does not have. */
export const LABELS = {
  en: { education: 'Education', certifications: 'Certifications', certificate: 'Certificate', allProjects: 'All projects', live: 'Live', code: 'Code', video: 'Video', downloads: 'Combined downloads', downloadsCount: '23,000+', blueprint: 'Blueprint', blueprintHint: 'Show the whole site as its blueprint', archNav: 'Architecture', archLabel: 'ARCHITECTURE', archMeta: 'CLOUD ERP · AWS FRANKFURT', archTitle: 'shelforia,', archAccent: 'layer by layer.', archLead: 'The cloud ERP I co-develop at cloudvibe, taken apart into the four layers every request travels through.' },
  de: { education: 'Ausbildung', certifications: 'Zertifikate', certificate: 'Zertifikat', allProjects: 'Alle Projekte', live: 'Live', code: 'Code', video: 'Video', downloads: 'Downloads insgesamt', downloadsCount: '23.000+', blueprint: 'Bauplan', blueprintHint: 'Die ganze Seite als Bauplan zeigen', archNav: 'Architektur', archLabel: 'ARCHITEKTUR', archMeta: 'CLOUD-ERP · AWS FRANKFURT', archTitle: 'shelforia,', archAccent: 'Schicht für Schicht.', archLead: 'Die Cloud-Warenwirtschaft, die ich bei cloudvibe mitentwickle, zerlegt in die vier Schichten, die jede Anfrage durchläuft.' },
  ar: { education: 'التعليم', certifications: 'الشهادات', certificate: 'شهادة', allProjects: 'جميع المشاريع', live: 'مباشر', code: 'الكود', video: 'فيديو', downloads: 'تحميل للكتب', downloadsCount: '+23,000', blueprint: 'المخطط', blueprintHint: 'عرض الموقع كاملاً كمخطط هندسي', archNav: 'البنية', archLabel: 'البنية التقنية', archMeta: 'ERP سحابي · AWS فرانكفورت', archTitle: 'shelforia،', archAccent: 'طبقة تلو الأخرى.', archLead: 'منصة ERP السحابية التي أشارك في تطويرها لدى cloudvibe، مفككة إلى الطبقات الأربع التي يمر بها كل طلب.' },
} as const;
