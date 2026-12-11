const {
    SlashCommandBuilder,
    MessageFlags,
    PermissionFlagsBits
} = require("discord.js");

const LinkRepository = require("../../repositories/LinkRepository");
const { resolveChannel } = require("../../services/guildSetup");
const { invalidateCategories } = require("../../services/categoryCache");
const logger = require("../../utils/logger");

module.exports = {

    data: new SlashCommandBuilder()

        .setName("deletelink")
        .setDescription("Delete a saved link")

        .setDefaultMemberPermissions(
            PermissionFlagsBits.Administrator
        )

        .addStringOption(option =>
            option
                .setName("title")
                .setDescription("Title of the link")
                .setRequired(true)
        ),

    async execute(interaction) {

        await interaction.deferReply({
            flags: MessageFlags.Ephemeral
        });

        const title = interaction.options.getString("title");

        const deleted = await LinkRepository.delete(title);
        invalidateCategories("Link");

        if (!deleted) {

            return interaction.editReply(
                "❌" + " Link not found."
            );

        }

        // Delete showcase message
        if (deleted.discordMessageId) {

            // The assigned channel: the one picked with the /setup
            // links_channel option (stored ID), else the canonical-name
            // channel. Never created here.
            const contentChannel = (await resolveChannel(
                interaction.guild, "links", { create: false }
            ).catch(() => null))?.channel || null;

            if (contentChannel) {

                try {

                    const message =
                        await contentChannel.messages.fetch(
                            deleted.discordMessageId
                        );

                    if (message) {
                        await message.delete();
                    }

                } catch (err) {
                    console.error(
                        "Couldn't delete link showcase message."
                    );
                }

            }

        }

        await logger({

            guild: interaction.guild,
            client: interaction.client,

            type: "LINK_DELETE",

            user: interaction.user,

            title: deleted.title

        });

        await interaction.editReply(
            `${"✅"} Deleted **${title}**`
        );

    }

};