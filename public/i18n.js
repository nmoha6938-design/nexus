const S = {
  home: ['الرئيسية', 'Home'], explore: ['استكشاف', 'Explore'], leaderboard: ['المتصدرون', 'Leaderboard'], badges: ['البادجات', 'Badges'],
  dashboard: ['لوحة التحكم', 'Dashboard'], owner: ['لوحة المالك', 'Owner panel'], staff: ['لوحة الإشراف', 'Moderation'],
  profile: ['بروفايلي', 'My profile'], settings: ['إعدادات البروفايل', 'Edit profile'], notifications: ['الإشعارات', 'Notifications'],
  login: ['الدخول بديسكورد', 'Sign in with Discord'], logout: ['تسجيل الخروج', 'Sign out'], publish: ['نشر كود', 'Publish'],
  hero_title: ['مكتبة الأكواد التي يبنيها مجتمعها', 'The code library its community builds'],
  hero_text: ['انشر أكوادك، اكتشف حلول الآخرين، وابنِ بروفايلك البرمجي. من الموقع أو من ديسكورد مباشرة.', 'Publish your code, find other people’s solutions and build your developer profile. On the web or straight from Discord.'],
  browse: ['تصفح الأكواد', 'Browse code'], add_bot: ['إضافة البوت', 'Add the bot'],
  trending: ['الرائج الآن', 'Trending'], featured: ['مختارات الإدارة', 'Featured'], latest: ['الأحدث', 'Latest'], view_all: ['عرض الكل', 'View all'],
  by_language: ['حسب لغة البرمجة', 'By language'],
  members: ['عضو', 'Members'], snippets: ['كود', 'Snippets'], views: ['مشاهدة', 'Views'], copies: ['نسخة', 'Copies'], likes: ['إعجاب', 'Likes'],
  followers: ['متابع', 'Followers'], following: ['يتابع', 'Following'], comments: ['التعليقات', 'Comments'],
  search_ph: ['ابحث بالعنوان أو الوصف أو الكود', 'Search titles, descriptions and code'], all_languages: ['كل اللغات', 'All languages'],
  sort_new: ['الأحدث', 'Newest'], sort_trending: ['الرائج', 'Trending'], sort_top: ['الأكثر إعجاباً', 'Most liked'], sort_views: ['الأكثر مشاهدة', 'Most viewed'],
  results: ['نتيجة', 'results'], empty: ['لا توجد أكواد هنا بعد.', 'No snippets here yet.'], be_first: ['انشر أول كود', 'Publish the first one'],
  prev: ['السابق', 'Previous'], next: ['التالي', 'Next'],
  copy: ['نسخ', 'Copy'], copied: ['تم النسخ', 'Copied'], download: ['تنزيل', 'Download'], raw: ['النص الخام', 'Raw'], share: ['مشاركة', 'Share'], link_copied: ['تم نسخ الرابط', 'Link copied'],
  like: ['إعجاب', 'Like'], save: ['حفظ', 'Save'], saved: ['المحفوظات', 'Saved'], fork: ['نسخة معدلة', 'Fork'], edit: ['تعديل', 'Edit'], delete: ['حذف', 'Delete'], report: ['إبلاغ', 'Report'],
  forked_from: ['معدل من', 'Forked from'], history: ['النسخ السابقة', 'Previous versions'], unlisted: ['غير مدرج', 'Unlisted'], public: ['عام', 'Public'], hidden: ['مخفي', 'Hidden'], is_featured: ['مميز', 'Featured'],
  write_comment: ['اكتب تعليقك', 'Write a comment'], send: ['إرسال', 'Send'], no_comments: ['لا توجد تعليقات بعد.', 'No comments yet.'], login_to_comment: ['سجّل دخولك لتشارك في النقاش.', 'Sign in to join the discussion.'],
  new_title: ['نشر كود جديد', 'Publish a snippet'], edit_title: ['تعديل الكود', 'Edit snippet'], f_title: ['العنوان', 'Title'], f_desc: ['الوصف', 'Description'], f_lang: ['لغة البرمجة', 'Language'],
  f_tags: ['الوسوم (افصل بفاصلة، 6 كحد أقصى)', 'Tags (comma separated, 6 max)'], f_vis: ['الظهور', 'Visibility'], f_code: ['الكود', 'Code'], submit: ['نشر', 'Publish'], save_changes: ['حفظ التغييرات', 'Save changes'],
  follow: ['متابعة', 'Follow'], unfollow: ['إلغاء المتابعة', 'Unfollow'], member_no: ['العضو رقم', 'Member #'], joined: ['انضم في', 'Joined'], skills: ['لغات البرمجة', 'Programming languages'],
  years: ['سنوات خبرة', 'years of experience'], no_badges: ['لا توجد بادجات بعد', 'No badges yet'], no_bio: ['لا توجد نبذة', 'No bio yet'], published_code: ['الأكواد المنشورة', 'Published code'],
  f_bio: ['نبذة عنك', 'About you'], f_accent: ['لون البروفايل', 'Profile colour'], f_status: ['الحالة', 'Status'], f_roles: ['مجالاتك (4 كحد أقصى)', 'Your areas (4 max)'],
  f_exp: ['سنوات الخبرة', 'Years of experience'], f_site: ['موقعك', 'Website'], f_github: ['اسم المستخدم في GitHub', 'GitHub username'], none: ['بدون', 'None'], add_language: ['إضافة لغة', 'Add language'], remove: ['إزالة', 'Remove'], profile_saved: ['تم حفظ البروفايل', 'Profile saved'],
  my_snippets: ['أكوادي', 'My snippets'], my_badges: ['بادجاتي', 'My badges'], following_feed: ['ممن أتابعهم', 'From people I follow'],
  score: ['نقطة', 'points'], rank_rule: ['10 نقاط لكل كود، 5 لكل إعجاب، ونقطة لكل 20 مشاهدة.', '10 points per snippet, 5 per like, 1 per 20 views.'],
  badges_intro: ['تُمنح تلقائياً حسب نشاطك، وبعضها تمنحه الإدارة.', 'Earned automatically from your activity; some are granted by the team.'],
  no_notifications: ['لا توجد إشعارات.', 'No notifications.'],
  n_like: ['أعجب بكودك', 'liked your snippet'], n_comment: ['علّق على كودك', 'commented on your snippet'], n_follow: ['بدأ بمتابعتك', 'started following you'], n_fork: ['أنشأ نسخة من كودك', 'forked your snippet'],
  n_report: ['أبلغ عن كود', 'reported a snippet'], n_badge: ['حصلت على بادج', 'You earned a badge'], n_featured: ['تم تمييز كودك', 'Your snippet was featured'], n_hidden: ['أخفت الإدارة كودك', 'Your snippet was hidden by the team'],
  n_removed: ['حذفت الإدارة كودك', 'Your snippet was removed by the team'], n_verified: ['تم توثيق حسابك', 'Your account is now verified'], n_broadcast: ['إعلان من الإدارة', 'Announcement'],
  overview: ['نظرة عامة', 'Overview'], users: ['الأعضاء', 'Members'], reports: ['البلاغات', 'Reports'], control: ['التحكم', 'Controls'], audit: ['سجل الإجراءات', 'Audit log'],
  week: ['هذا الأسبوع', 'this week'], open_reports: ['بلاغ مفتوح', 'Open reports'], banned: ['محظور', 'Banned'], daily: ['الأكواد خلال 14 يوماً', 'Snippets over 14 days'],
  ban: ['حظر', 'Ban'], unban: ['رفع الحظر', 'Unban'], verify: ['توثيق', 'Verify'], unverify: ['إلغاء التوثيق', 'Unverify'], make_mod: ['تعيين مشرف', 'Make moderator'], remove_mod: ['إزالة الإشراف', 'Remove moderator'],
  grant_badge: ['منح أو سحب بادج', 'Grant or remove badge'], ban_reason: ['سبب الحظر', 'Ban reason'], report_reason: ['سبب الإبلاغ', 'Reason for the report'],
  report_sent: ['وصل بلاغك إلى الإدارة', 'Your report was sent'], no_reports: ['لا توجد بلاغات مفتوحة.', 'No open reports.'], hide: ['إخفاء', 'Hide'], unhide: ['إظهار', 'Unhide'], dismiss: ['إغلاق', 'Dismiss'],
  feature: ['تمييز', 'Feature'], unfeature: ['إلغاء التمييز', 'Unfeature'],
  maintenance: ['وضع الصيانة (يوقف التعديل لغير الإدارة)', 'Maintenance mode (read only for members)'], publishing: ['السماح بالنشر', 'Allow publishing'], comments_on: ['السماح بالتعليقات', 'Allow comments'],
  announce_ar: ['شريط الإعلان (عربي)', 'Announcement banner (Arabic)'], announce_en: ['شريط الإعلان (إنجليزي)', 'Announcement banner (English)'],
  broadcast: ['إرسال إشعار لكل الأعضاء', 'Notify every member'], sent_to: ['وصل الإشعار إلى', 'Delivered to'], custom_badges: ['البادجات المخصصة', 'Custom badges'], create_badge: ['إنشاء بادج', 'Create badge'],
  name_ar: ['الاسم بالعربية', 'Arabic name'], name_en: ['الاسم بالإنجليزية', 'English name'], desc_ar: ['الوصف بالعربية', 'Arabic description'], desc_en: ['الوصف بالإنجليزية', 'English description'], icon: ['الأيقونة', 'Icon'], color: ['اللون', 'Colour'],
  export: ['تصدير بيانات المنصة', 'Export platform data'], done: ['تم', 'Done'], cancel: ['إلغاء', 'Cancel'], confirm: ['تأكيد', 'Confirm'],
  confirm_delete: ['سيتم حذف هذا العنصر نهائياً.', 'This will be permanently deleted.'],
  footer: ['مكتبة أكواد مفتوحة', 'An open code library'], not_found_page: ['الصفحة غير موجودة', 'Page not found'], login_needed: ['تحتاج إلى تسجيل الدخول لعرض هذه الصفحة.', 'Sign in to view this page.'],
  banned_note: ['حسابك محظور من النشر', 'Your account is banned from publishing'],
  /* errors */
  e_login_required: ['سجّل دخولك أولاً', 'Sign in first'], e_banned: ['حسابك محظور', 'Your account is banned'], e_maintenance: ['المنصة في وضع الصيانة', 'Nexus is under maintenance'],
  e_publishing_closed: ['النشر متوقف مؤقتاً', 'Publishing is paused'], e_comments_closed: ['التعليقات متوقفة مؤقتاً', 'Comments are paused'], e_forbidden: ['لا تملك صلاحية لهذا الإجراء', 'You are not allowed to do that'],
  e_not_found: ['غير موجود', 'Not found'], e_title_short: ['العنوان قصير جداً', 'The title is too short'], e_code_empty: ['الكود فارغ', 'The code is empty'], e_code_long: ['الكود أطول من الحد المسموح', 'The code is too long'],
  e_bad_language: ['اختر لغة برمجة', 'Choose a language'], e_slow_down: ['طلبات كثيرة، انتظر قليلاً', 'Too many requests, wait a moment'], e_bad_url: ['الرابط يجب أن يبدأ بـ http', 'The link must start with http'],
  e_comment_empty: ['التعليق فارغ', 'The comment is empty'], e_reason_short: ['اكتب سبباً أوضح', 'Give a clearer reason'], e_self_follow: ['لا يمكنك متابعة نفسك', 'You cannot follow yourself'],
  e_protected_user: ['هذا الحساب محمي', 'This account is protected'], e_message_empty: ['اكتب النص', 'Write a message'], e_badge_name: ['اكتب الاسم باللغتين', 'Enter both names'], e_user_unknown: ['هذا العضو غير مسجل', 'Unknown member'],
  e_bad_request: ['طلب غير صالح', 'Invalid request'], e_server: ['حدث خطأ غير متوقع', 'Something went wrong'],
  e_oauth_failed: ['تعذر تسجيل الدخول بديسكورد. حاول مرة أخرى.', 'Discord sign-in failed. Try again.'], e_oauth_missing: ['تسجيل الدخول غير مهيأ بعد', 'Sign-in is not configured yet'],
};

export let lang = localStorage.getItem('lang') || 'ar';
export const t = (key) => S[key]?.[lang === 'en' ? 1 : 0] ?? key;
export const pick = (pair) => pair[lang === 'en' ? 1 : 0];
export function setLang(next) {
  lang = next === 'en' ? 'en' : 'ar';
  localStorage.setItem('lang', lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}
setLang(lang);
