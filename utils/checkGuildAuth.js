// Guild authorization for every interaction, plus the shared
// allowlist test for the message/join event handlers.
//
// Fails closed in every direction:
// - DMs are refused, except the bot owner running /sync (the one
//   command deliberately usable outside a guild).
// - An empty ALLOWED_GUILD_IDS refuses every guild unless
//   ALLOW_ALL_GUILDS=true was set explicitly — a missing or
//   typo'd variable must never silently mean "every server".
const { MessageFlags } = require("discord.js");
const config = require("../config/config");

function isGuildAllowed(guildId) {
    if (!guildId) return false;
    if (config.allowAllGuilds) return true;
    return config.allowedGuildIds.includes(guildId);
}

async function deny(interaction, msg) {
    try {
        if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content: msg, components: [] });
        } else {
            await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
        }
    } catch {}
    return false;
}

async function checkGuildAuth(interaction) {
    if (!interaction.guildId) {
        const isOwnerSync =
            interaction.commandName === "sync" &&
            config.botOwnerId &&
            interaction.user?.id === config.botOwnerId;
        if (isOwnerSync) return true;
        return deny(interaction, "❌ This bot only works inside its authorized servers.");
    }

    if (!isGuildAllowed(interaction.guildId)) {
        return deny(interaction, "❌ This server is not authorized to use this bot.");
    }
    return true;
}

module.exports = checkGuildAuth;
module.exports.isGuildAllowed = isGuildAllowed;
