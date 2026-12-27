// Languages: id -> [label, devicon folder or null, highlight.js grammar, file extension]
export const LANGUAGES = {
  javascript: ['JavaScript', 'javascript', 'javascript', 'js'],
  typescript: ['TypeScript', 'typescript', 'typescript', 'ts'],
  python: ['Python', 'python', 'python', 'py'],
  java: ['Java', 'java', 'java', 'java'],
  csharp: ['C#', 'csharp', 'csharp', 'cs'],
  cpp: ['C++', 'cplusplus', 'cpp', 'cpp'],
  c: ['C', 'c', 'c', 'c'],
  go: ['Go', 'go', 'go', 'go'],
  rust: ['Rust', 'rust', 'rust', 'rs'],
  php: ['PHP', 'php', 'php', 'php'],
  ruby: ['Ruby', 'ruby', 'ruby', 'rb'],
  swift: ['Swift', 'swift', 'swift', 'swift'],
  kotlin: ['Kotlin', 'kotlin', 'kotlin', 'kt'],
  dart: ['Dart', 'dart', 'dart', 'dart'],
  lua: ['Lua', 'lua', 'lua', 'lua'],
  html: ['HTML', 'html5', 'xml', 'html'],
  css: ['CSS', 'css3', 'css', 'css'],
  sql: ['SQL', 'postgresql', 'sql', 'sql'],
  bash: ['Bash', 'bash', 'bash', 'sh'],
  r: ['R', 'r', 'r', 'r'],
  scala: ['Scala', 'scala', 'scala', 'scala'],
  elixir: ['Elixir', 'elixir', 'elixir', 'ex'],
  haskell: ['Haskell', 'haskell', 'haskell', 'hs'],
  json: ['JSON', 'json', 'json', 'json'],
  yaml: ['YAML', 'yaml', 'yaml', 'yml'],
};

export const DEV_ROLES = {
  frontend: ['واجهات أمامية', 'Frontend'],
  backend: ['خوادم', 'Backend'],
  fullstack: ['متكامل', 'Full stack'],
  bots: ['بوتات ديسكورد', 'Discord bots'],
  mobile: ['تطبيقات جوال', 'Mobile'],
  games: ['ألعاب', 'Game dev'],
  data: ['بيانات وذكاء اصطناعي', 'Data and AI'],
  devops: ['تشغيل وبنية تحتية', 'DevOps'],
  security: ['أمن معلومات', 'Security'],
  design: ['تصميم', 'Design'],
};

export const STATUSES = {
  open: ['متاح للتعاون', 'Open to collaborate'],
  hiring: ['أبحث عن مبرمجين', 'Hiring'],
  work: ['أبحث عن عمل', 'Looking for work'],
  learning: ['أتعلم حالياً', 'Learning'],
  busy: ['مشغول', 'Busy'],
};

export const LEVELS = {
  1: ['مبتدئ', 'Beginner'],
  2: ['متوسط', 'Intermediate'],
  3: ['متقدم', 'Advanced'],
  4: ['خبير', 'Expert'],
};

// Automatic badges. `earned` receives the user row plus aggregated stats.
export const BADGES = [
  { id: 'owner', icon: 'crown', color: '#f5b301', ar: ['المالك', 'مالك منصة Nexus'], en: ['Owner', 'Owner of Nexus'], earned: (u, s, ownerId) => u.id === ownerId },
  { id: 'moderator', icon: 'shield', color: '#3b82f6', ar: ['مشرف', 'يشرف على محتوى المنصة'], en: ['Moderator', 'Moderates the library'], earned: (u) => u.is_moderator },
  { id: 'verified', icon: 'badge-check', color: '#06b6d4', ar: ['موثّق', 'حساب موثّق من الإدارة'], en: ['Verified', 'Verified by the team'], earned: (u) => u.is_verified },
  { id: 'early', icon: 'rocket', color: '#8b5cf6', ar: ['من الأوائل', 'ضمن أول 100 عضو'], en: ['Early member', 'One of the first 100 members'], earned: (u) => u.number <= 100 },
  { id: 'first', icon: 'sprout', color: '#22c55e', ar: ['البداية', 'نشر أول كود'], en: ['First code', 'Published a first snippet'], earned: (u, s) => s.snippets >= 1 },
  { id: 'contributor', icon: 'package', color: '#14b8a6', ar: ['مساهم', 'نشر 10 أكواد'], en: ['Contributor', 'Published 10 snippets'], earned: (u, s) => s.snippets >= 10 },
  { id: 'prolific', icon: 'library', color: '#0ea5e9', ar: ['غزير الإنتاج', 'نشر 50 كوداً'], en: ['Prolific', 'Published 50 snippets'], earned: (u, s) => s.snippets >= 50 },
  { id: 'liked', icon: 'heart', color: '#ec4899', ar: ['محبوب', 'حصل على 25 إعجاباً'], en: ['Well liked', 'Received 25 likes'], earned: (u, s) => s.likes >= 25 },
  { id: 'star', icon: 'star', color: '#f59e0b', ar: ['نجم', 'حصل على 100 إعجاب'], en: ['Star', 'Received 100 likes'], earned: (u, s) => s.likes >= 100 },
  { id: 'views', icon: 'eye', color: '#6366f1', ar: ['مشهور', 'تجاوزت أكواده 1000 مشاهدة'], en: ['Popular', '1,000 views across snippets'], earned: (u, s) => s.views >= 1000 },
  { id: 'featured', icon: 'sparkles', color: '#a855f7', ar: ['مختار', 'له كود مميز من الإدارة'], en: ['Featured', 'Has a featured snippet'], earned: (u, s) => s.featured >= 1 },
  { id: 'polyglot', icon: 'languages', color: '#10b981', ar: ['متعدد اللغات', 'نشر بخمس لغات مختلفة'], en: ['Polyglot', 'Published in five languages'], earned: (u, s) => s.languages >= 5 },
  { id: 'helpful', icon: 'messages-square', color: '#f97316', ar: ['متعاون', 'كتب 20 تعليقاً'], en: ['Helpful', 'Wrote 20 comments'], earned: (u, s) => s.comments >= 20 },
  { id: 'influencer', icon: 'users', color: '#ef4444', ar: ['صاحب جمهور', 'يتابعه 10 أعضاء'], en: ['Followed', '10 followers'], earned: (u, s) => s.followers >= 10 },
  { id: 'solver', icon: 'lightbulb', color: '#eab308', ar: ['حلّال المشاكل', 'اختير رده حلاً لطلب كود'], en: ['Problem solver', 'An answer was accepted'], earned: (u, s) => s.solved >= 1 },
  { id: 'challenger', icon: 'target', color: '#f43f5e', ar: ['متحدٍّ', 'شارك في تحدٍّ برمجي'], en: ['Challenger', 'Entered a code challenge'], earned: (u, s) => s.entries >= 1 },
  { id: 'curator', icon: 'folder', color: '#0891b2', ar: ['منسّق', 'أنشأ مجموعة أكواد'], en: ['Curator', 'Created a collection'], earned: (u, s) => s.collections >= 1 },
];

// UI emojis uploaded to the Discord application: key -> [lucide icon, color]
export const UI_EMOJIS = {
  logo: ['hexagon', '#6d5efc'], code: ['code-xml', '#6d5efc'], user: ['user', '#3b82f6'], users: ['users', '#0ea5e9'],
  heart: ['heart', '#ec4899'], eye: ['eye', '#6366f1'], copy: ['copy', '#64748b'], save: ['bookmark', '#f59e0b'],
  search: ['search', '#14b8a6'], star: ['star', '#f59e0b'], crown: ['crown', '#f5b301'], shield: ['shield', '#3b82f6'],
  chart: ['chart-column', '#8b5cf6'], gear: ['settings', '#64748b'], link: ['link', '#0ea5e9'], bolt: ['zap', '#eab308'],
  clock: ['clock', '#94a3b8'], trophy: ['trophy', '#f59e0b'], flag: ['flag', '#ef4444'], ban: ['ban', '#ef4444'],
  check: ['check', '#22c55e'], cross: ['x', '#ef4444'], warn: ['triangle-alert', '#f97316'], info: ['info', '#3b82f6'],
  plus: ['plus', '#22c55e'], trash: ['trash-2', '#ef4444'], megaphone: ['megaphone', '#f97316'], lock: ['lock', '#94a3b8'],
  globe: ['globe', '#06b6d4'], server: ['server', '#8b5cf6'], refresh: ['refresh-cw', '#14b8a6'], book: ['book-open', '#6366f1'],
  message: ['message-square', '#10b981'], terminal: ['terminal', '#22c55e'], wrench: ['wrench', '#f97316'], sparkles: ['sparkles', '#a855f7'],
  dice: ['dices', '#8b5cf6'], level: ['trending-up', '#22c55e'], target: ['target', '#f43f5e'], help: ['circle-question-mark', '#0ea5e9'],
  rss: ['rss', '#f97316'], folder: ['folder', '#0891b2'],
};
