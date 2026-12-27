import { ChannelType, InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { LANGUAGES } from '../catalog.js';

// Discord has no Arabic locale, so descriptions carry both languages.
const d = (en, ar) => `${ar} | ${en}`;
const contexts = [InteractionContextType.Guild, InteractionContextType.BotDM];
const command = (name, en, ar) => new SlashCommandBuilder().setName(name).setDescription(d(en, ar)).setContexts(contexts);
const languageChoices = Object.entries(LANGUAGES).map(([value, [name]]) => ({ name, value }));
const userOption = (en, ar, required = false) => (o) => o.setName('user').setDescription(d(en, ar)).setRequired(required);
const snippetOption = (o) => o.setName('id').setDescription(d('Snippet ID', 'رقم الكود')).setRequired(true).setMaxLength(20);

export const commands = [
  command('bot', 'About the bot', 'عن البوت')
    .addSubcommand((s) => s.setName('info').setDescription(d('Bot and platform information', 'معلومات البوت والمنصة'))),
  command('user', 'Members', 'الأعضاء')
    .addSubcommand((s) => s.setName('info').setDescription(d('Member information', 'معلومات عضو')).addUserOption(userOption('Member', 'العضو'))),
  command('profile', 'Nexus profile', 'بروفايل Nexus').addUserOption(userOption('Member', 'العضو')),
  command('badges', 'All badges', 'كل البادجات'),
  command('dashboard', 'Your dashboard', 'لوحة التحكم الخاصة بك'),
  command('publish', 'Publish code', 'نشر كود'),
  command('search', 'Search the library', 'البحث في المكتبة')
    .addStringOption((o) => o.setName('query').setDescription(d('Search text', 'نص البحث')).setRequired(true).setMaxLength(80))
    .addStringOption((o) => o.setName('language').setDescription(d('Programming language', 'لغة البرمجة')).addChoices(...languageChoices.slice(0, 25))),
  command('snippet', 'Show a snippet', 'عرض كود').addStringOption(snippetOption),
  command('latest', 'Newest snippets', 'أحدث الأكواد'),
  command('top', 'Leaderboard', 'المتصدرون'),
  command('language', 'Reply language', 'لغة الردود').addStringOption((o) =>
    o.setName('language').setDescription(d('Choose', 'اختر')).setRequired(true)
      .addChoices({ name: 'العربية', value: 'ar' }, { name: 'English', value: 'en' })),
  command('help', 'All commands', 'كل الأوامر'),
  command('ticket', 'Open a support ticket', 'فتح تذكرة دعم'),
  command('random', 'A random snippet', 'كود عشوائي')
    .addStringOption((o) => o.setName('language').setDescription(d('Programming language', 'لغة البرمجة')).addChoices(...languageChoices.slice(0, 25))),
  command('rank', 'Level and XP', 'المستوى ونقاط الخبرة').addUserOption(userOption('Member', 'العضو')),
  command('challenge', 'Current code challenge', 'التحدي البرمجي الحالي'),
  command('requests', 'Open code requests', 'طلبات الأكواد المفتوحة'),
  command('request', 'Ask for a piece of code', 'اطلب كوداً'),
  command('feed', 'Post new snippets in a channel', 'نشر الأكواد الجديدة في قناة')
    .setContexts([InteractionContextType.Guild])
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('set').setDescription(d('Choose the channel', 'اختيار القناة'))
      .addChannelOption((o) => o.setName('channel').setDescription(d('Channel', 'القناة')).setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((o) => o.setName('language').setDescription(d('Only this language', 'لغة محددة فقط')).addChoices(...languageChoices.slice(0, 25))))
    .addSubcommand((s) => s.setName('off').setDescription(d('Stop the feed', 'إيقاف النشر التلقائي'))),

  // Hidden from everyone without Administrator; the handler also checks the account ID.
  command('owner', 'Owner tools', 'أدوات المالك')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('panel').setDescription(d('Control panel', 'لوحة التحكم')))
    .addSubcommand((s) => s.setName('ban').setDescription(d('Ban a member', 'حظر عضو'))
      .addUserOption(userOption('Member', 'العضو', true))
      .addStringOption((o) => o.setName('reason').setDescription(d('Reason', 'السبب')).setMaxLength(200)))
    .addSubcommand((s) => s.setName('unban').setDescription(d('Lift a ban', 'رفع الحظر')).addUserOption(userOption('Member', 'العضو', true)))
    .addSubcommand((s) => s.setName('verify').setDescription(d('Verify a member', 'توثيق عضو'))
      .addUserOption(userOption('Member', 'العضو', true))
      .addBooleanOption((o) => o.setName('value').setDescription(d('On or off', 'تفعيل أو إلغاء'))))
    .addSubcommand((s) => s.setName('moderator').setDescription(d('Set a moderator', 'تعيين مشرف'))
      .addUserOption(userOption('Member', 'العضو', true))
      .addBooleanOption((o) => o.setName('value').setDescription(d('On or off', 'تفعيل أو إلغاء'))))
    .addSubcommand((s) => s.setName('feature').setDescription(d('Feature a snippet', 'تمييز كود'))
      .addStringOption(snippetOption)
      .addBooleanOption((o) => o.setName('value').setDescription(d('On or off', 'تفعيل أو إلغاء'))))
    .addSubcommand((s) => s.setName('hide').setDescription(d('Hide a snippet', 'إخفاء كود'))
      .addStringOption(snippetOption)
      .addBooleanOption((o) => o.setName('value').setDescription(d('On or off', 'تفعيل أو إلغاء'))))
    .addSubcommand((s) => s.setName('delete').setDescription(d('Delete a snippet', 'حذف كود')).addStringOption(snippetOption))
    .addSubcommand((s) => s.setName('challenge').setDescription(d('Start a challenge', 'إطلاق تحدٍّ'))
      .addStringOption((o) => o.setName('title').setDescription(d('Title', 'العنوان')).setRequired(true).setMaxLength(100))
      .addStringOption((o) => o.setName('description').setDescription(d('Task', 'المطلوب')).setRequired(true).setMaxLength(1000))
      .addIntegerOption((o) => o.setName('days').setDescription(d('Days', 'المدة بالأيام')).setMinValue(1).setMaxValue(60))
      .addStringOption((o) => o.setName('language').setDescription(d('Language', 'اللغة')).addChoices(...languageChoices.slice(0, 25))))
    .addSubcommand((s) => s.setName('announce').setDescription(d('Notify every member', 'إشعار لكل الأعضاء'))
      .addStringOption((o) => o.setName('message').setDescription(d('Text', 'النص')).setRequired(true).setMaxLength(300)))
    .addSubcommand((s) => s.setName('badge-create').setDescription(d('Create a badge', 'إنشاء بادج'))
      .addStringOption((o) => o.setName('name_ar').setDescription(d('Arabic name', 'الاسم بالعربية')).setRequired(true).setMaxLength(30))
      .addStringOption((o) => o.setName('name_en').setDescription(d('English name', 'الاسم بالإنجليزية')).setRequired(true).setMaxLength(30))
      .addStringOption((o) => o.setName('icon').setDescription(d('Icon', 'الأيقونة')).setRequired(true).setAutocomplete(true))
      .addStringOption((o) => o.setName('color').setDescription(d('Hex color like #6d5efc', 'اللون مثل #6d5efc'))))
    .addSubcommand((s) => s.setName('badge-give').setDescription(d('Give a badge', 'منح بادج'))
      .addUserOption(userOption('Member', 'العضو', true))
      .addStringOption((o) => o.setName('badge').setDescription(d('Badge', 'البادج')).setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s.setName('badge-remove').setDescription(d('Remove a badge', 'سحب بادج'))
      .addUserOption(userOption('Member', 'العضو', true))
      .addStringOption((o) => o.setName('badge').setDescription(d('Badge', 'البادج')).setRequired(true).setAutocomplete(true))),
].map((c) => c.toJSON());
