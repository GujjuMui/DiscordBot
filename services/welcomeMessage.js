// Welcome message posted when verification completes.
//
// Shared by the direct-grant Verify button flow
// (events/verificationButtonHandler.js) and the legacy modal flow
// (events/verificationModalHandler.js), so a verified member gets
// exactly one welcome.
//
// The channel is the existing one an admin picked with
// /verification config (welcome_channel — e.g. the server's
// general chat), else an existing 🎀┃welcome channel. It is
// NEVER created: the welcome belongs in a channel the server
// already uses, not a separate one the bot spawns. The Server
// Map button links the resolved server-map channel; the "How to
// Join" button links the clan join panel channel (how-to-join),
// where members react to gain tryout access — the tryout channel
// itself is hidden until then, so linking it directly would land
// new members on a channel they cannot see. Tryout is only the
// fallback when no panel channel is set. A
// failure to resolve or send returns false and never throws, so
// a welcome failure can never undo a successful verification.
const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const { resolveChannel } = require("./guildSetup");

const HORNET_RED = 0xED4245;

function isId(value) {
    return /^\d+$/.test(String(value || ""));
}

async function postVerificationWelcome(guild, member) {
    if (!guild || !member) return false;

    let welcomeChannel = null;
    try {
        const resolved = await resolveChannel(
            guild, "welcome", { create: false }
        );
        welcomeChannel = resolved?.channel || null;
    } catch (err) {
        console.error("[welcomeMessage] Failed to resolve welcome channel:", err.message);
        return false;
    }
    if (!welcomeChannel) {
        console.warn(
            `[welcomeMessage] No welcome channel set for guild ${guild.id} — ` +
            "welcome not sent. Pick one with /verification config welcome_channel."
        );
        return false;
    }

    const serverMapId = await (async () => {
        try {
            // Looked up, never created: a Verify click must not
            // spawn a category + channel.
            const resolved = await resolveChannel(guild, "serverMap", { create: false });
            return resolved?.channel?.id || "";
        } catch {
            return "";
        }
    })();
    const howToJoinId = await (async () => {
        try {
            const panel = await resolveChannel(guild, "howToJoin", { create: false });
            if (panel?.channel?.id) return panel.channel.id;
            const resolved = await resolveChannel(guild, "tryout", { create: false });
            return resolved?.channel?.id || "";
        } catch {
            return "";
        }
    })();

    const embed = new EmbedBuilder()
        .setColor(HORNET_RED)
        .setDescription(
            `🐝 Welcome to **${guild.name}**, ${member}! Enjoy your stay.`
        );

    const buttons = [];
    if (isId(serverMapId)) {
        buttons.push(
            new ButtonBuilder()
                .setLabel("Server Map")
                .setEmoji("🗺️")
                .setStyle(ButtonStyle.Link)
                .setURL(`https://discord.com/channels/${guild.id}/${serverMapId}`)
        );
    }
    if (isId(howToJoinId)) {
        buttons.push(
            new ButtonBuilder()
                .setLabel("How to Join")
                .setEmoji("🤝")
                .setStyle(ButtonStyle.Link)
                .setURL(`https://discord.com/channels/${guild.id}/${howToJoinId}`)
        );
    }

    const components = buttons.length
        ? [new ActionRowBuilder().addComponents(...buttons)]
        : [];

    try {
        await welcomeChannel.send({ embeds: [embed], components });
        return true;
    } catch (err) {
        console.error("[welcomeMessage] Failed to send welcome message:", err.message);
        return false;
    }
}

module.exports = { postVerificationWelcome, HORNET_RED };
