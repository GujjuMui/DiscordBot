// One shared resolver for every channel / role the bot needs.
//
// Problem this solves: channel and role IDs used to be copied by hand
// into config/guild.json (or CHANNEL_*/ROLE_* env vars) before the bot
// could work at all. Now nothing needs to be configured up front:
//
//   stored ID (guild.json, or BotSettings in Mongo) -> use it
//   else a channel/role with the canonical name -> use it, remember it
//   else create it under its group category and remember it
//
// "Remember it" means: persist the resolved ID with
// configLoader.updateSetting() (BotSettings in Mongo, so it survives a
// restart) AND write it into the in-memory static settings object in
// the same process, so consumers that read config/settings directly
// see it immediately.
//
// Banners / embed images are Discord CDN URLs — they cannot be
// created, so a missing one is skipped gracefully (see bannerUrl()).
// Never invent an image URL.

const { ChannelType, PermissionFlagsBits } = require("discord.js");

const settings = require("../config/settings");
const { getSettings, updateSetting } = require("../config/configLoader");

// Channels are grouped into separate categories by what they are
// for — not all under one HORNET category. A channel key maps to a
// group; a group maps to the category name shown in the channel list.
const CATEGORY_NAMES = Object.freeze({
    gallery: "🎴 FATE GALLERY",
    verification: "✅ VERIFICATION",
    clan: "⚔️ CLAN",
    bot: "🤖 HORNET"
});

const CHANNEL_CATEGORIES = Object.freeze({
    cards: "gallery",
    arts: "gallery",
    links: "gallery",
    verification: "verification",
    onboarding: "verification",
    serverRules: "verification",
    main_welcome: "verification",
    welcome: "verification",
    serverSupport: "verification",
    tryout: "clan",
    tournaments: "clan",
    serverMap: "clan",
    howToJoin: "clan",
    logs: "bot"
});

// The self-roles channel is not a CHANNEL_NAMES key; it lives in
// the bot category with the logs channel.
const SELFROLES_CATEGORY = "bot";

// Who may see what before verifying. This is the whole VERIFICATION
// category — verification, onboarding, server rules, server guide,
// welcome and server support. @everyone keeps ViewChannel there so
// a new member can read the rules and verify. Every other managed
// category hides from @everyone until the Member role is granted
// (see applyVisibility). The "broadcast" channel the user meant is
// the onboarding / welcome channel, which is already in this set —
// there is no separate announcements channel. To make another
// channel visible to unverified members, add its key here AND make
// sure it resolves under the verification category.
const VISIBLE_TO_UNVERIFIED = Object.freeze(new Set([
    "verification",
    "onboarding",
    "serverRules",
    "main_welcome",
    "welcome",
    "serverSupport"
]));

// Canonical channel names. The six name-based channels keep the
// names they always had; the ID-based ones get the names the welcome
// text already mentioned (server-rules, welcome, server-support).
const CHANNEL_NAMES = Object.freeze({
    cards: "🎴┃sfa-cards",
    arts: "🎨┃sfa-arts",
    links: "📺┃content",
    verification: "📝┃verification",
    tournaments: "tournaments",
    logs: "🐝┃hornet-logs",
    welcome: "🎀┃welcome",
    main_welcome: "📖┃server-guide",
    serverMap: "🗺️┃server-map",
    howToJoin: "🤝┃how-to-join",
    tryout: "🏅┃tryouts",
    onboarding: "👋┃onboarding",
    serverRules: "📃┃server-rules",
    serverSupport: "💬┃server-support"
});

const SELFROLES_CHANNEL_NAME = "🎭┃self-roles";

// The six channels below are looked up BY NAME everywhere
// (savecard, refreshgallery, logger, ...), so their settings value
// must stay a name — never an ID. Every other channel key holds an
// ID (or ""), and the resolver persists the ID there.
const NAME_CHANNEL_KEYS = new Set([
    "cards", "arts", "links", "verification", "tournaments", "logs"
]);

// Canonical role names. Every role the bot creates fresh gets an
// emoji prefix plus its plain name in the default font — role names
// are plain strings in Discord, so bold or other formatting is not
// possible in a role name; the emoji is what makes them stand out.
// Colour role names are the plain colour names; faction / ping roles
// keep the exact names the self-role panel already expects (see
// utils/selfRoleComponents.js emoji maps) so those maps stay
// untouched.
// Roles created by v1.8–v1.10 carry the same names in Mathematical
// Bold Script instead ("𝓜𝓮𝓶𝓫𝓮𝓻" for "Member"). The resolver
// still recognises those styled names and renames them back to
// plain on the next /setup run — see destyleRoleName() and
// normalizeRoleName() below. Nothing ever styles a name any more.
const ROLE_DEFS = Object.freeze({
    member: { name: "👤 Member" },
    pendingTryout: { name: "⏳ Pending Tryout" },
    clanMemberAS: { name: "⚔️ Clan Member AS" },
    clanMemberEU: { name: "⚔️ Clan Member EU" },
    pendingTryoutAS: { name: "⏳ Pending Tryout AS" },
    pendingTryoutEU: { name: "⏳ Pending Tryout EU" },
    tryoutTesterAS: { name: "🧪 Tryout Tester AS" },
    tryoutTesterEU: { name: "🧪 Tryout Tester EU" }
});

// Only the colour roles are canonical across servers — the 10
// colours are the same everywhere, so they stay a fixed table.
// Faction and ping roles are per-guild custom lists now
// (services/selfRoleCustom.js): each server builds its own with
// /selfroles faction-add / ping-add, seeded once from whatever it
// already had configured. Their names live in the guild's own
// roles and in the per-guild BotSettings record — never here.
const ROLE_GROUPS = Object.freeze({
    color: Object.freeze({
        red: { name: "🔴 Red", color: 0xED4245 },
        black: { name: "⚫ Black", color: 0x2B2D31 },
        cyan: { name: "🔹 Cyan", color: 0x00FFFF },
        pink: { name: "🩷 Pink", color: 0xFF69B4 },
        orange: { name: "🟠 Orange", color: 0xFFA500 },
        brown: { name: "🟤 Brown", color: 0x8B4513 },
        blue: { name: "🔵 Blue", color: 0x3498DB },
        green: { name: "🟢 Green", color: 0x2ECC71 },
        violet: { name: "🟣 Violet", color: 0x8A2BE2 },
        yellow: { name: "🟡 Yellow", color: 0xFEE75C }
    })
});

const MANAGE_CHANNELS_MESSAGE =
    "❌ I need the **Manage Channels** permission to set up channels.";
const MANAGE_ROLES_MESSAGE =
    "❌ I need the **Manage Roles** permission to create roles.";

function isId(value) {
    return /^\d+$/.test(String(value || ""));
}

// Thrown when the bot cannot create what it needs. `message` is
// already the user-facing string — callers reply with it, they do not
// invent a new one. Event handlers (member join) catch it and skip
// quietly instead: a missing channel must never break a join.
class SetupPermissionError extends Error {
    constructor(message) {
        super(message);
        this.code = "MISSING_PERMISSION";
    }
}

function botMember(guild) {
    return guild?.members?.me || null;
}

function requirePermission(guild, flag, message) {
    const me = botMember(guild);
    if (!me?.permissions?.has(flag)) {
        throw new SetupPermissionError(message);
    }
}

// ---- mutation spacing (Wick anti-nuke safety) ----
//
// Every channel/role creation, move, rename, overwrite edit and
// delete the bot makes through this module goes through one
// serialized queue with a minimum gap between mutations. A
// /setup run that needs 30+ creations therefore takes about a
// minute instead of bursting — mass-create bursts are exactly
// what anti-nuke bots (Wick) ban for. Serialization also closes
// the check-then-create race where two concurrent resolves both
// create the same channel/role.
// Zero under `node --test` (NODE_TEST_CONTEXT is set by the test
// runner, never in production) so the suite does not wait out
// real spacing between mocked mutations.
const MUTATION_SPACING_MS = process.env.NODE_TEST_CONTEXT ? 0 : 1600;
let mutationQueue = Promise.resolve();
let lastMutationAt = 0;

function spacedMutation(fn) {
    const run = async () => {
        const wait = lastMutationAt + MUTATION_SPACING_MS - Date.now();
        if (wait > 0) {
            await new Promise(resolve => setTimeout(resolve, wait));
        }
        lastMutationAt = Date.now();
        return fn();
    };
    const result = mutationQueue.then(run, run);
    // Keep the queue alive across failures.
    mutationQueue = result.then(() => {}, () => {});
    return result;
}

// ---- stored values (static guild.json first, BotSettings second) ----

async function mergedSettings(guild) {
    if (!guild?.id) return null;
    return getSettings(guild.id).catch(() => null);
}

async function storedChannelValue(guild, key) {
    const fromStatic = settings.channels?.[key];
    if (fromStatic) return fromStatic;
    const merged = await mergedSettings(guild);
    if (merged?.channels?.[key]) return merged.channels[key];
    // A channel picked with a slash-command channel option (e.g. a
    // verification channel whose name is not the canonical one) is
    // remembered in extras, so the name-based settings value is never
    // overwritten with an ID (see NAME_CHANNEL_KEYS above).
    return merged?.extras?.[`${key}ChannelId`] || "";
}

async function storedRoleValue(guild, key) {
    const fromStatic = settings.roles?.[key];
    if (fromStatic) return fromStatic;
    const merged = await mergedSettings(guild);
    return merged?.roles?.[key] || "";
}

async function storedGroupedRoleValue(guild, group, sub) {
    const fromStatic = settings.roles?.[group]?.[sub];
    if (fromStatic) return fromStatic;
    const merged = await mergedSettings(guild);
    return merged?.roles?.[group]?.[sub] || "";
}

async function storedSelfRolesChannel(guild) {
    const fromStatic = settings.selfRoles?.channel;
    if (fromStatic) return fromStatic;
    const merged = await mergedSettings(guild);
    return merged?.selfRoles?.channel || "";
}

// ---- persistence (BotSettings + in-memory static settings) ----

async function persistChannel(guild, key, channel) {
    const id = channel.id;
    if (NAME_CHANNEL_KEYS.has(key)) {
        // Name-based key: the name IS the identifier, so nothing to
        // persist when the channel already has the canonical name.
        // A picked channel with a different name is remembered by ID
        // in extras instead (its settings value stays a name).
        if (channel.name !== CHANNEL_NAMES[key]) {
            await updateSetting(guild.id, "extras", `${key}ChannelId`, id);
        }
        return;
    }
    settings.channels[key] = id;
    await updateSetting(guild.id, "channels", key, id);
}

async function persistRole(guild, key, id) {
    settings.roles[key] = id;
    await updateSetting(guild.id, "roles", key, id);
}

async function persistGroupedRole(guild, group, sub, id) {
    if (!settings.roles[group]) settings.roles[group] = {};
    settings.roles[group][sub] = id;
    // Nested maps cannot round-trip through BotSettings.roles (a flat
    // Map of String), so the three groups travel as one JSON blob in
    // extras.roleGroups — getSettings() unflattens it back.
    const merged = await mergedSettings(guild);
    const groups = {
        color: { ...(merged?.roles?.color || settings.roles.color || {}) },
        faction: { ...(merged?.roles?.faction || settings.roles.faction || {}) },
        ping: { ...(merged?.roles?.ping || settings.roles.ping || {}) }
    };
    groups[group][sub] = id;
    await updateSetting(guild.id, "extras", "roleGroups", JSON.stringify(groups));
}

async function persistSelfRolesChannel(guild, id) {
    settings.selfRoles.channel = id;
    await updateSetting(guild.id, "channels", "selfRolesChannel", id);
}

// ---- creation helpers ----

// The category a channel key belongs to ("selfRoles" for the
// self-roles channel). Unknown keys have no category.
function categoryNameFor(key) {
    if (key === "selfRoles") return CATEGORY_NAMES[SELFROLES_CATEGORY];
    const group = CHANNEL_CATEGORIES[key];
    return group ? CATEGORY_NAMES[group] : null;
}

// Find or create the category a channel key belongs to. Throws
// SetupPermissionError when creation needs Manage Channels.
// applyVisibility() runs on a newly created category so its
// overwrites are right from the start; a failure there only warns —
// the category (and the channel being built under it) still stands.
async function ensureCategory(guild, key) {
    requirePermission(guild, PermissionFlagsBits.ManageChannels, MANAGE_CHANNELS_MESSAGE);
    const name = categoryNameFor(key);
    if (!name) throw new Error(`Unknown category for key: ${key}`);
    let category = guild.channels.cache.find(
        c => c.type === ChannelType.GuildCategory && c.name === name
    );
    if (!category) {
        category = await spacedMutation(() => guild.channels.create({
            name,
            type: ChannelType.GuildCategory
        }));
        try {
            await applyVisibility(guild);
        } catch (err) {
            console.warn("[guildSetup] applyVisibility failed for new category:", err.message);
        }
    }
    return category;
}

// Move a bot-managed channel (found by canonical name) into its
// group category. Best effort only — it must never fail a resolve.
// Channels found by a stored ID are deliberately NOT moved: the
// owner may have placed a picked channel somewhere on purpose.
async function placeInCategory(guild, key, channel) {
    try {
        const category = await ensureCategory(guild, key);
        if (channel.parentId !== category.id
            && typeof channel.setParent === "function") {
            await spacedMutation(() => channel.setParent(category.id)).catch(() => {});
        }
    } catch {
        // No Manage Channels, or creation failed — the channel still
        // works where it is; /setup reports it on its next run.
    }
}

// The pre-v1.8 single "HORNET" category: after /setup has moved the
// managed channels into their group categories, delete it — but
// ONLY if it is empty. A category that still holds any channel
// (including channels the bot never managed) is left alone.
async function cleanupLegacyCategory(guild) {
    const legacy = guild.channels.cache.find(
        c => c.type === ChannelType.GuildCategory && c.name === "HORNET"
    );
    if (!legacy) return false;
    const stillUsed = guild.channels.cache.find(c => c.parentId === legacy.id);
    if (stillUsed) return false;
    if (typeof legacy.delete !== "function") return false;
    await spacedMutation(() => legacy.delete()).catch(() => {});
    return true;
}

// ---- visibility ----

// Members with no roles see only the VERIFICATION category
// (verification, onboarding, rules, guide, welcome, support — the
// channels a new member needs to read the rules and verify). Every
// other managed category hides from @everyone until the Member role
// is granted — verification grants it, see
// events/verificationModalHandler.js. The bot's own role is always
// allowed so it can see and manage everything. Categories the bot
// does not manage are never touched.
async function applyVisibility(guild) {
    // The Member role opens the hidden categories. Resolving it may
    // create it (via the resolver, plain name) — a SetupPermission
    // error propagates so the caller can say so clearly.
    const { role: memberRole } = await resolveRole(guild, "member");
    const me = botMember(guild);
    const botRole = me?.roles?.botRole || me?.roles?.highest || null;
    const everyone = guild.roles?.everyone || null;
    if (!everyone) return;
    for (const [group, name] of Object.entries(CATEGORY_NAMES)) {
        const category = guild.channels.cache.find(
            c => c.type === ChannelType.GuildCategory && c.name === name
        );
        if (!category) continue;
        if (typeof category.permissionOverwrites?.edit !== "function") continue;
        const openToUnverified =
            [...VISIBLE_TO_UNVERIFIED].some(key => CHANNEL_CATEGORIES[key] === group);
        // The open category is read-only for @everyone: new
        // members read the rules and verify, they do not post.
        // (The support channel keeps its own explicit overwrite
        // allowing sends, which wins over the category deny.)
        await spacedMutation(() => category.permissionOverwrites.edit(everyone, {
            ViewChannel: openToUnverified,
            ...(openToUnverified ? { SendMessages: false } : {})
        }));
        await spacedMutation(() => category.permissionOverwrites.edit(memberRole, { ViewChannel: true }));
        if (botRole) {
            await spacedMutation(() => category.permissionOverwrites.edit(botRole, { ViewChannel: true }));
        }
    }
}

async function findChannelByStoredValue(guild, stored) {
    if (!stored) return null;
    if (isId(stored)) {
        return guild.channels.cache.get(stored)
            || await guild.channels.fetch(stored).catch(() => null);
    }
    return guild.channels.cache.find(c => c.name === stored) || null;
}

function findRoleByStoredValue(guild, stored) {
    if (!stored) return null;
    if (isId(stored)) return guild.roles.cache.get(stored) || null;
    return guild.roles.cache.find(r => r.name === stored) || null;
}

// ---- legacy styled-name migration (v1.8–v1.10 -> v1.11) ----
//
// Roles created by v1.8–v1.10 carry their name in Mathematical Bold
// Script ("𝓜𝓮𝓶𝓫𝓮𝓻" instead of "Member"). v1.11 creates plain
// names, and — so the next /setup run neither leaves the old styled
// roles behind nor creates plain duplicates next to them — the
// resolver recognises a styled name as the canonical one and renames
// it back to plain. destyleRoleName() maps the script code points
// back to plain ASCII (the three capitals that live outside the main
// script block — E U+2130, G U+1D4A2, O U+1D4AA — are handled
// explicitly); every other character passes through unchanged. This
// is migration only: nothing ever styles a name any more.
const SCRIPT_CAPITAL_EXCEPTIONS = new Map([
    [0x2130, "E"],
    [0x1D4A2, "G"],
    [0x1D4AA, "O"]
]);

function destyleRoleName(name) {
    return [...String(name ?? "")].map(ch => {
        const cp = ch.codePointAt(0);
        if (SCRIPT_CAPITAL_EXCEPTIONS.has(cp)) return SCRIPT_CAPITAL_EXCEPTIONS.get(cp);
        if (cp >= 0x1D4D0 && cp <= 0x1D4E9) return String.fromCharCode(0x41 + (cp - 0x1D4D0));
        if (cp >= 0x1D4EA && cp <= 0x1D503) return String.fromCharCode(0x61 + (cp - 0x1D4EA));
        return ch;
    }).join("");
}

// Find a role by its canonical (plain) name. A role that still
// carries the v1.8–v1.10 styled form of that name matches too, via
// destyleRoleName(). An exact plain-name match wins over a styled
// one when both exist. Roles with any other name never match.
function findRoleByCanonicalName(guild, canonicalName) {
    const exact = guild.roles.cache.find(r => r.name === canonicalName);
    if (exact) return exact;
    return guild.roles.cache.find(r => destyleRoleName(r.name) === canonicalName) || null;
}

// Rename a managed role back to its plain canonical name when it
// still carries a styled name. Only a role whose de-styled name
// equals the canonical name is touched — a role the owner renamed
// to anything else, or any unrelated role, is never renamed.
// Renaming needs Manage Roles: without it the role is left alone
// and keeps working under its old name (the next /setup run tries
// again). A rename failure (e.g. the role sits above the bot in the
// hierarchy) is swallowed the same way — the role still works.
async function normalizeRoleName(guild, role, canonicalName) {
    if (!role || role.name === canonicalName) return role;
    if (destyleRoleName(role.name) !== canonicalName) return role;
    if (typeof role.setName !== "function") return role;
    const me = botMember(guild);
    if (!me?.permissions?.has(PermissionFlagsBits.ManageRoles)) return role;
    try {
        await spacedMutation(() => role.setName(canonicalName));
    } catch {
        // Hierarchy or a transient failure — the role still works
        // under its old name.
    }
    return role;
}

// ---- public resolver ----

// Returns { channel, created } or null when { create: false } and
// nothing resolves. Throws SetupPermissionError when creation needs
// Manage Channels and the bot does not have it.
async function resolveChannel(guild, key, { create = true } = {}) {
    const canonical = CHANNEL_NAMES[key];
    if (!canonical) throw new Error(`Unknown channel key: ${key}`);

    const stored = await storedChannelValue(guild, key);
    const channel = await findChannelByStoredValue(guild, stored);
    if (channel && isId(stored)) {
        // Found by stored ID: the admin placed this channel
        // where it is on purpose — never re-parent it, or a
        // routine resolve (e.g. writing a log) would undo a
        // manual rearrange and recreate the old category.
        return { channel, created: false };
    }
    if (channel) {
        // Found via a stored *name* (static settings): adopt it
        // as the bot-managed channel and place it in its group
        // category, same as the canonical-name lookup below.
        await persistChannel(guild, key, channel);
        await placeInCategory(guild, key, channel);
        return { channel, created: false };
    }

    const byName = guild.channels.cache.find(c => c.name === canonical) || null;
    if (byName) {
        await persistChannel(guild, key, byName);
        // Found by canonical name: it is a bot-managed channel, so
        // move it into its group category if it sits elsewhere
        // (e.g. left over from the old single HORNET category).
        await placeInCategory(guild, key, byName);
        return { channel: byName, created: false };
    }

    if (!create) return null;

    const category = await ensureCategory(guild, key);
    const created = await spacedMutation(() => guild.channels.create({
        name: canonical,
        type: ChannelType.GuildText,
        parent: category.id
    }));
    await persistChannel(guild, key, created);
    return { channel: created, created: true };
}

// Self-roles channel: stored under selfRoles.channel (static) /
// channels.selfRolesChannel (BotSettings). Same resolve order as
// resolveChannel, canonical name "🎭┃self-roles".
async function resolveSelfRolesChannel(guild, { create = true } = {}) {
    const stored = await storedSelfRolesChannel(guild);
    let channel = await findChannelByStoredValue(guild, stored);
    if (channel) {
        // Stored ID: admin-placed, never re-parent (see
        // resolveChannel).
        return { channel, created: false };
    }

    channel = guild.channels.cache.find(c => c.name === SELFROLES_CHANNEL_NAME) || null;
    if (channel) {
        await persistSelfRolesChannel(guild, channel.id);
        await placeInCategory(guild, "selfRoles", channel);
        return { channel, created: false };
    }

    if (!create) return null;

    const category = await ensureCategory(guild, "selfRoles");
    channel = await spacedMutation(() => guild.channels.create({
        name: SELFROLES_CHANNEL_NAME,
        type: ChannelType.GuildText,
        parent: category.id
    }));
    await persistSelfRolesChannel(guild, channel.id);
    return { channel, created: true };
}

// Returns { role, created } or null when { create: false }.
// Throws SetupPermissionError when creation needs Manage Roles.
async function resolveRole(guild, key, { create = true } = {}) {
    const def = ROLE_DEFS[key];
    if (!def) throw new Error(`Unknown role key: ${key}`);

    const stored = await storedRoleValue(guild, key);
    let role = findRoleByStoredValue(guild, stored);
    if (role) return { role: await normalizeRoleName(guild, role, def.name), created: false };

    role = findRoleByCanonicalName(guild, def.name);
    if (role) {
        await persistRole(guild, key, role.id);
        return { role: await normalizeRoleName(guild, role, def.name), created: false };
    }

    if (!create) return null;

    requirePermission(guild, PermissionFlagsBits.ManageRoles, MANAGE_ROLES_MESSAGE);
    role = await spacedMutation(() => guild.roles.create({ name: def.name }));
    await persistRole(guild, key, role.id);
    return { role, created: true };
}

async function resolveGroupedRole(guild, group, sub, { create = true } = {}) {
    const def = ROLE_GROUPS[group]?.[sub];
    if (!def) throw new Error(`Unknown role group key: ${group}.${sub}`);

    const stored = await storedGroupedRoleValue(guild, group, sub);
    let role = findRoleByStoredValue(guild, stored);
    if (role) return { role: await normalizeRoleName(guild, role, def.name), created: false };

    role = findRoleByCanonicalName(guild, def.name);
    if (role) {
        await persistGroupedRole(guild, group, sub, role.id);
        return { role: await normalizeRoleName(guild, role, def.name), created: false };
    }

    if (!create) return null;

    requirePermission(guild, PermissionFlagsBits.ManageRoles, MANAGE_ROLES_MESSAGE);
    role = await spacedMutation(() => guild.roles.create(
        def.color ? { name: def.name, color: def.color } : { name: def.name }
    ));
    await persistGroupedRole(guild, group, sub, role.id);
    return { role, created: true };
}

// Resolve every canonical self-role group role (creating any that
// are missing). Only the colour roles are canonical — faction /
// ping roles are per-guild custom lists (services/selfRoleCustom.js)
// and are never created here. Returns
// { color: { sub: role }, faction: {}, ping: {} } — the faction /
// ping maps stay empty; callers read them from getCustomLists().
async function ensureSelfRoleGroups(guild) {
    const out = { color: {}, faction: {}, ping: {} };
    for (const group of Object.keys(ROLE_GROUPS)) {
        for (const sub of Object.keys(ROLE_GROUPS[group])) {
            const { role } = await resolveGroupedRole(guild, group, sub);
            out[group][sub] = role;
        }
    }
    return out;
}

// Merged self-role group IDs without creating anything. Colour IDs
// come from the canonical table (static guild.json first,
// BotSettings fills the gaps). Faction / ping IDs come from the
// guild's custom lists (services/selfRoleCustom.js, seeded once
// from whatever the guild already had configured) — keyed by role
// ID, since custom entries have no stable sub-key. Used by the
// select handler, which must match the roles the panel was built
// from.
async function getSelfRoleGroupIds(guild) {
    const merged = await mergedSettings(guild);
    const color = {};
    for (const sub of Object.keys(ROLE_GROUPS.color)) {
        color[sub] = settings.roles?.color?.[sub]
            || merged?.roles?.color?.[sub]
            || "";
    }
    const { getCustomLists } = require("./selfRoleCustom");
    const { factions, pings } = await getCustomLists(guild);
    const faction = {};
    for (const entry of factions) faction[entry.roleId] = entry.roleId;
    const ping = {};
    for (const entry of pings) ping[entry.roleId] = entry.roleId;
    return { color, faction, ping };
}

// Merged self-role banner URLs. BotSettings wins over the static
// file (same as channels / roles everywhere else) so a banner set
// with /selfroles banner-set survives a restart instead of being
// shadowed by the old URL in guild.json.
async function getSelfRoleBanners(guild) {
    const merged = await mergedSettings(guild);
    const banners = { ...(settings.selfRoles?.banners || {}) };
    for (const [key, value] of Object.entries(merged?.selfRoles?.banners || {})) {
        if (value) banners[key] = value;
    }
    return banners;
}

// A banner / embed image is a URL the user uploaded — it cannot be
// created. Return the URL, or null so the caller skips that image.
function bannerUrl(banners, key) {
    const url = banners?.[key];
    return typeof url === "string" && url.length > 0 ? url : null;
}

// Remember a channel the owner picked with a slash-command channel
// option: the panel is posted there, and the choice is persisted so
// the next run resolves the same channel (extras for name-based keys,
// the normal channels slot for ID-based keys).
async function rememberPickedChannel(guild, key, channel) {
    // The self-roles channel lives under selfRoles.channel (static)
    // / channels.selfRolesChannel (BotSettings), not channels[key].
    if (key === "selfRoles") {
        await persistSelfRolesChannel(guild, channel.id);
        return;
    }
    if (NAME_CHANNEL_KEYS.has(key)) {
        await updateSetting(guild.id, "extras", `${key}ChannelId`, channel.id);
        return;
    }
    await persistChannel(guild, key, channel);
}

module.exports = {
    CATEGORY_NAMES,
    CHANNEL_CATEGORIES,
    VISIBLE_TO_UNVERIFIED,
    CHANNEL_NAMES,
    NAME_CHANNEL_KEYS,
    SELFROLES_CHANNEL_NAME,
    ROLE_DEFS,
    ROLE_GROUPS,
    destyleRoleName,
    MANAGE_CHANNELS_MESSAGE,
    MANAGE_ROLES_MESSAGE,
    SetupPermissionError,
    spacedMutation,
    ensureCategory,
    categoryNameFor,
    cleanupLegacyCategory,
    applyVisibility,
    resolveChannel,
    resolveSelfRolesChannel,
    resolveRole,
    resolveGroupedRole,
    ensureSelfRoleGroups,
    getSelfRoleGroupIds,
    getSelfRoleBanners,
    bannerUrl,
    rememberPickedChannel
};
