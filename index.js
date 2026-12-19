/**
 * LASRP Embeds
 * A small bot that posts the LASRP info cards (Components V2).
 *
 * Commands (Administrator, or a role in MGMT_ROLE_IDS):
 *   !sendcoc                 posts the Chain of Command in this channel
 *   !sendcoc #channel        ...in another channel
 *   !senddepembed            posts the Departments card in this channel
 *   !senddepembed #channel   ...in another channel
 *
 * The command message is deleted once the card is posted.
 *
 * - The TEXT of each card is below (CARD TEXT).
 * - The banner, footer and colour of each card are in .env.
 *
 * To add another card: add its text below, add a line to CARDS,
 * then add <KEY>_BANNER_URL, <KEY>_FOOTER_URL and <KEY>_COLOR to .env.
 */

require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');

/* ================================================================== */
/* CARD TEXT                                                           */
/* Edit the text between the ` marks. Do not use the ` sign inside.   */
/* Role mentions are shown but never ping anyone.                      */
/* ================================================================== */

const CHAIN_OF_COMMAND = `
# CHAIN OF COMMAND
*The official command structure of the Los Angeles State Roleplay, listed from highest rank to lowest.*

▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬

<@&1555123918401175582>
> <@&1554932074396262521> — <@1341803243835232337> and <@1500208368768254094>
> <@&1554932143363195100> — <@1569827943956348962> and <@1360880570640371784>
> <@&1554932440735420457> — <@1526041131232661626> and <@1516910005322776765> and <@1436049778952765532>

▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬

<@&1554936752836448316>
> <@&1554932453657944174>
> <@&1554932453800419378>
> <@&1554932454966436022>

▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬

<@&1554932456677838938>
`;

const DEPARTMENTS = `
# 🌴 Los Angeles State Roleplay __Departments__

- [**Los Angeles County Sheriff Department**](https://discord.gg/WD3fCFWHzE)
- [**California Highway Patrol Department**](https://discord.gg/jyYmegp2M)
- [**Los Angeles Fire Department**](https://discord.gg/J4BZmEcxY)
- [**Los Angeles Police Department**](https://discord.gg/hu37p3Z99S)

> Here are all of the **LASRP Departments**! If you would like to open a new Department or manage one, please open a __Directive+__ ticket in <#1555195399520784436>.
`;

/* ================================================================== */
/* CARDS: command name -> text, and the start of its .env settings     */
/* ================================================================== */

const CARDS = {
  sendcoc: { title: 'Chain of Command', text: CHAIN_OF_COMMAND, env: 'COC' },
  senddepembed: { title: 'Departments', text: DEPARTMENTS, env: 'DEPARTMENTS' },
};

/* ================================================================== */
/* SETTINGS (.env)                                                     */
/* ================================================================== */

const env = (key, fallback = '') =>
  String(process.env[key] ?? fallback)
    .trim()
    .replace(/^["']|["']$/g, '');

const TOKEN = env('DISCORD_TOKEN');
const PREFIX = env('COMMAND_PREFIX', '!') || '!';
const MGMT_ROLE_IDS = [...new Set(env('MGMT_ROLE_IDS').match(/\d{17,20}/g) || [])];

// "092b6d", "#092b6d" or "0x092b6d" -> number
function parseColor(value) {
  const v = String(value ?? '')
    .trim()
    .replace(/^#|^0x/i, '');
  return /^[0-9a-f]{6}$/i.test(v) ? parseInt(v, 16) : null;
}
const DEFAULT_COLOR = parseColor(env('EMBED_COLOR')) ?? 0x092b6d;

const isLink = (v) => /^https?:\/\/\S+$/i.test(v);

// settings of one card, read from .env each time it is posted
function cardSettings(card) {
  const banner = env(`${card.env}_BANNER_URL`);
  const footer = env(`${card.env}_FOOTER_URL`);
  return {
    banner: isLink(banner) ? banner : null,
    footer: isLink(footer) ? footer : null,
    color: parseColor(env(`${card.env}_COLOR`)) ?? DEFAULT_COLOR,
    raw: { banner, footer },
  };
}

/* ================================================================== */
/* BUILDING A CARD (banner, text, footer)                              */
/* ================================================================== */

const divider = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
const image = (url) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(url));

function buildCard(card) {
  const { banner, footer, color } = cardSettings(card);
  const container = new ContainerBuilder().setAccentColor(color);
  if (banner) container.addMediaGalleryComponents(image(banner)).addSeparatorComponents(divider());
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(card.text.trim()));
  if (footer) container.addSeparatorComponents(divider()).addMediaGalleryComponents(image(footer));
  return container;
}

/* ================================================================== */
/* BOT                                                                 */
/* ================================================================== */

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

function canUse(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  return MGMT_ROLE_IDS.some((id) => member.roles.cache.has(id));
}

// a short reply that removes itself (and the command) after a few seconds
async function notice(message, content, seconds = 6) {
  const reply = await message.reply({ content, allowedMentions: { repliedUser: false } }).catch(() => null);
  setTimeout(() => {
    reply?.delete().catch(() => {});
    message.delete().catch(() => {});
  }, seconds * 1000);
}

function reason(err) {
  if (err?.code === 50013 || err?.code === 50001) {
    return 'I am missing permissions in that channel (I need View Channel and Send Messages).';
  }
  if (err?.code === 50035) {
    return 'Discord rejected the card. A banner or footer link in .env is probably wrong (it must be a direct image link).';
  }
  return err?.message || 'unknown error';
}

client.on('messageCreate', async (message) => {
  try {
    if (message.author.bot || !message.guild || !message.content.startsWith(PREFIX)) return;

    const [name = '', ...args] = message.content.slice(PREFIX.length).trim().split(/\s+/);
    const card = CARDS[name.toLowerCase()];
    if (!card) return;

    if (!canUse(message.member)) return notice(message, 'You do not have permission to use this command.');

    // optional #channel (a mention or a channel ID)
    let channel = message.channel;
    const channelId = (args.join(' ').match(/\d{17,20}/) || [])[0];
    if (channelId) {
      channel = await message.guild.channels.fetch(channelId).catch(() => null);
      if (!channel || !channel.isTextBased()) return notice(message, 'I could not find that channel.');
    }

    const length = card.text.trim().length;
    if (length > 4000) {
      return notice(message, `The ${card.title} text is ${length} characters. Discord allows 4000, so shorten it in index.js.`, 12);
    }

    try {
      await channel.send({
        components: [buildCard(card)],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      });
    } catch (err) {
      console.error(`[embeds] could not post the ${card.title} in #${channel.name}: ${err.message}`);
      return notice(message, `Could not post the ${card.title}. ${reason(err)}`, 12);
    }

    console.log(`[embeds] ${message.author.tag} posted the ${card.title} in #${channel.name}`);
    if (channel.id === message.channel.id) message.delete().catch(() => {});
    else notice(message, `Posted the ${card.title} in <#${channel.id}>.`);
  } catch (err) {
    console.error('[embeds]', err);
  }
});

client.once('clientReady', () => {
  console.log(`[embeds] logged in as ${client.user.tag}`);
  for (const [command, card] of Object.entries(CARDS)) {
    const s = cardSettings(card);
    const status = (value, ok) => (!value ? 'none' : ok ? 'set' : 'NOT A LINK, skipped');
    console.log(
      `[embeds] ${PREFIX}${command} · banner: ${status(s.raw.banner, s.banner)} · footer: ${status(s.raw.footer, s.footer)} · ` +
        `colour: #${s.color.toString(16).padStart(6, '0')}`,
    );
  }
  if (!MGMT_ROLE_IDS.length) console.log('[embeds] MGMT_ROLE_IDS is empty, so only Administrators can use the commands.');
});

process.on('unhandledRejection', (err) => console.error('[embeds] unhandled error:', err));

if (!TOKEN) {
  console.error('[embeds] DISCORD_TOKEN is missing. Add it to .env (or Railway Variables).');
  process.exit(1);
}

client.login(TOKEN).catch((err) => {
  if (/disallowed intents/i.test(err.message)) {
    console.error('[embeds] Turn on "Message Content Intent": Developer Portal > your app > Bot > Privileged Gateway Intents.');
  } else if (/token/i.test(err.message)) {
    console.error('[embeds] The token was rejected. Reset it in the Developer Portal and paste the new one into DISCORD_TOKEN.');
  } else {
    console.error('[embeds] could not log in:', err.message);
  }
  process.exit(1);
});
