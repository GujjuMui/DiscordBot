const {
    SlashCommandBuilder,
    MessageFlags
} = require("discord.js");

const ArtRepository = require("../../repositories/ArtRepository");

const { generateArtId } = require("../../utils/idGenerator");

const { resolveChannel } = require("../../services/guildSetup");
const { invalidateCategories } = require("../../services/categoryCache");

const saveImage = require("../../utils/saveImage");

const logger = require("../../utils/logger");

const { createArtEmbed } = require("../../utils/embedBuilder");

module.exports = {

    data: new SlashCommandBuilder()

        .setName("saveart")
        .setDescription("Upload SFA Artwork")

        .addAttachmentOption(option =>
            option
                .setName("image")
                .setDescription("Artwork image")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("name")
                .setDescription("Artwork name")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("category")
                .setDescription("Example: Lynx, Marcus, Tournament, Official")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("tags")
                .setDescription("Separate tags with commas")
                .setRequired(false)
        ),

    async execute(interaction) {

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const image = interaction.options.getAttachment("image");
        const name = interaction.options.getString("name");
        const category =
            interaction.options.getString("category");
        const tagString =
            interaction.options.getString("tags") || "";

        const tags = tagString
            .split(",")
            .map(tag => tag.trim())
            .filter(Boolean);

        // The assigned channel: the one picked with the /setup
        // arts_channel option (stored ID), else the canonical-name
        // channel. Never created here.
        const channel = (await resolveChannel(
            interaction.guild, "arts", { create: false }
        ).catch(() => null))?.channel || null;

        if (!channel) {

            return interaction.editReply(
                "❌" + " #sfa-arts channel not found."
            );

        }

        // Generate + upload + create, retrying with a fresh ID if
        // the generated one collides with an existing artwork (the
        // ID counter can lag behind the collection after a move).
        let art = null;
        for (let attempt = 0; attempt < 3 && !art; attempt++) {
            const artId = await generateArtId();

            const imageFile = await saveImage(
                image,
                "arts",
                artId
            );

            try {
                art = await ArtRepository.create({

                    artId,
                    artName: name,
                    category,
                    tags,

                    imageFile,

                    uploader: interaction.user.username,
                    uploaderId: interaction.user.id

                });
        invalidateCategories("Art");
            } catch (err) {
                if (err.code !== 11000 || attempt === 2) throw err;
            }
        }

const { embed, files } = createArtEmbed(art, 0, 1);

const message = await channel.send({

    embeds: [embed],

    files

});

        art.discordMessageId = message.id;
        art.messageUrl = message.url;

        await ArtRepository.update(art.artId, { discordMessageId: message.id, messageUrl: message.url });

        await logger({

    guild: interaction.guild,

    client: interaction.client,

    type: "ART_CREATE",

    user: interaction.user,

    id: art.artId,

    title: art.artName

});

        await interaction.editReply(
            `${"✅"} Artwork saved!\n\nArt ID: **${art.artId}**`
        );

    }

};