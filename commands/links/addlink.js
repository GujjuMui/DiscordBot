const {
    SlashCommandBuilder,
    MessageFlags,
    EmbedBuilder
} = require("discord.js");

const LinkRepository = require("../../repositories/LinkRepository");
const { resolveChannel } = require("../../services/guildSetup");
const { invalidateCategories } = require("../../services/categoryCache");
const logger = require("../../utils/logger");

module.exports = {

    data: new SlashCommandBuilder()

        .setName("addlink")
        .setDescription("Save a useful SFA link")

        .addStringOption(option =>
            option
                .setName("title")
                .setDescription("Link title")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("url")
                .setDescription("Website URL")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("category")
                .setDescription("Category")
                .setRequired(true)
        ),

    async execute(interaction) {

        await interaction.deferReply({
            flags: MessageFlags.Ephemeral
        });

        const title = interaction.options.getString("title");
        const rawUrl = interaction.options.getString("url");
        const category = interaction.options.getString("category");

        // Only http(s) links, stored normalized. Any other scheme
        // (javascript:, data:, file:) is rejected, and the stored
        // href cannot break out of the markdown link it is
        // rendered into later.
        let url;
        try {
            const parsed = new URL(rawUrl);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                throw new Error("unsupported protocol");
            }
            url = parsed.href;
        } catch {
            return interaction.editReply({
                content: "❌ Invalid URL. Please provide a valid URL starting with `https://` or `http://`."
            });
        }

        const link = await LinkRepository.create({

            title,
            url,
            category,

            addedBy: interaction.user.username,
            addedById: interaction.user.id

        });
        invalidateCategories("Link");

        await logger({

        guild: interaction.guild,
        client: interaction.client,

        type: "LINK_CREATE",

        user: interaction.user,

        title: title

});

        // The assigned channel: the one picked with the /setup
        // links_channel option (stored ID), else the canonical-name
        // channel. Never created here.
        const contentChannel = (await resolveChannel(
            interaction.guild, "links", { create: false }
        ).catch(() => null))?.channel || null;

        if (contentChannel) {

            const contentEmbed = new EmbedBuilder()

                .setColor("#00b894")
                .setTitle(`${"🔗"} ${title}`)

                .addFields(

                    {
                        name: `${"📄"} Category`,
                        value: category,
                        inline: true
                    },

                    {
                        name: `${"❤️"} Favorites`,
                        value: "0",
                        inline: true
                    },

                    {
                        name: `${"👤"} Added By`,
                        value: interaction.user.toString(),
                        inline: true
                    },

                    {
    name: `${"🌐"} Link`,
    value: url
}

                )

                .setTimestamp();

            const message = await contentChannel.send({
                embeds: [contentEmbed]
            });

            link.discordMessageId = message.id;
            await LinkRepository.update(link.title, { discordMessageId: message.id });

        }

        const embed = new EmbedBuilder()

            .setColor("#00b894")
            .setTitle(`${"🔗"} Link Saved`)

            .addFields(

                {
                    name: "Title",
                    value: title
                },

                {
                    name: "Category",
                    value: category,
                    inline: true
                },

                {
                    name: "Added By",
                    value: interaction.user.toString(),
                    inline: true
                },

                {
                    name: "URL",
                    value: url
                }

            )

            .setTimestamp();

        await interaction.editReply({
            embeds: [embed]
        });

    }

};