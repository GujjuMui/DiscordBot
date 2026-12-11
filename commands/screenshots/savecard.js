const {
    SlashCommandBuilder,
    MessageFlags
} = require("discord.js");

const { createCardEmbed } = require("../../utils/embedBuilder");

const CardRepository = require("../../repositories/CardRepository");

const { generateCardId } = require("../../utils/idGenerator");

const { resolveChannel } = require("../../services/guildSetup");
const { invalidateCategories } = require("../../services/categoryCache");

const saveImage = require("../../utils/saveImage");

const logger = require("../../utils/logger");

module.exports = {

    data: new SlashCommandBuilder()

        .setName("savecard")
        .setDescription("Upload an SFA Card")

        .addAttachmentOption(option =>
            option
                .setName("image")
                .setDescription("Card image")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("name")
                .setDescription("Card name")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("character")
                .setDescription("Character")
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName("category")
                .setDescription("Card category")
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
        const character = interaction.options.getString("character");
        const tagString = interaction.options.getString("tags") || "";

        const tags = tagString
            .split(",")
            .map(tag => tag.trim())
            .filter(Boolean);

        // The assigned channel: the one picked with the /setup
        // cards_channel option (stored ID), else the canonical-name
        // channel. Never created here.
        const channel = (await resolveChannel(
            interaction.guild, "cards", { create: false }
        ).catch(() => null))?.channel || null;

        if (!channel) {

            return interaction.editReply({
                content: "❌" + " Channel #sfa-cards not found."
                });
        }

        // Generate + upload + create, retrying with a fresh ID if
        // the generated one collides with an existing card (the
        // ID counter can lag behind the collection after a move).
        let card = null;
        for (let attempt = 0; attempt < 3 && !card; attempt++) {
            const cardId = await generateCardId();

            const imageFile = await saveImage(
                image,
                "cards",
                cardId
            );

            try {
                card = await CardRepository.create({

                        cardId,
                        cardName: name,
                        character,
                        category: interaction.options.getString("category"),
                        tags,
                        imageFile,

                        uploader: interaction.user.username,
                        uploaderId: interaction.user.id

                        });
        invalidateCategories("Card");
            } catch (err) {
                if (err.code !== 11000 || attempt === 2) throw err;
            }
        }

const { embed, files } = createCardEmbed(card, 0, 1);

const message = await channel.send({

    embeds: [embed],

    files

});

        card.discordMessageId = message.id;

        card.messageUrl = message.url;

        await CardRepository.update(card.cardId, { discordMessageId: message.id, messageUrl: message.url });

        await logger({

    guild: interaction.guild,

    client: interaction.client,

    type: "CARD_CREATE",

    user: interaction.user,

    id: card.cardId,

    title: card.cardName

});

       await interaction.editReply({
        content: `${"✅"} Card saved successfully!\n\nCard ID: **${card.cardId}**`
        });

    }

};