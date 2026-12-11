const ArtRepository = require("../repositories/ArtRepository");
const { MessageFlags } = require("discord.js");
const { resolveChannel } = require("../services/guildSetup");
const { invalidateCategories } = require("../services/categoryCache");
const checkAdminPermission = require("../utils/checkAdminPermission");

module.exports = async interaction => {
    if (!interaction.isButton()) return false;

    const { customId } = interaction;
    if (customId !== "delete_confirm" && customId !== "delete_cancel") {
        return false;
    }

    if (customId === "delete_cancel") {
        await interaction.update({
            content: "❌ Deletion cancelled.",
            embeds: [],
            components: [],
        });
        return true;
    }

    // Re-check admin rights at confirm time, not just when
    // /deleteart produced the button.
    if (!(await checkAdminPermission(interaction))) return true;

    const match = interaction.message.content.match(/ART-?\d+/);
    if (!match) {
        await interaction.reply({
            content: "❌ Couldn't find Art ID.",
            flags: MessageFlags.Ephemeral,
        });
        return true;
    }

    const artId = match[0];
    const art = await ArtRepository.findByCode(artId);

    if (!art) {
        await interaction.reply({
            content: "❌ Artwork not found.",
            flags: MessageFlags.Ephemeral,
        });
        return true;
    }

    // The assigned channel: the one picked with the /setup
    // arts_channel option (stored ID), else the canonical-name
    // channel. Never created here.
    const channel = (await resolveChannel(
        interaction.guild, "arts", { create: false }
    ).catch(() => null))?.channel || null;

    if (channel && art.discordMessageId) {
        try {
            const message = await channel.messages.fetch(art.discordMessageId);
            await message.delete();
        } catch {
            console.error("Couldn't delete artwork message.");
        }
    }

    await ArtRepository.delete(artId);
    invalidateCategories("Art");

    await interaction.update({
        content: `✅ ${art.artName} deleted successfully.`,
        embeds: [],
        components: [],
    });

    return true;
};

module.exports.customIdPrefixes = ["delete_confirm", "delete_cancel"];
