const {
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder
} = require("discord.js");
const checkPermission = require("../utils/checkPermission");

module.exports = async (interaction) => {

    if (!interaction.isButton()) return false;

    // Re-check authorization here, not just in the command that
    // produced the button/modal: trust can be revoked while the
    // message lingers, and a future non-ephemeral producer must
    // not expose unauthenticated edits.
    if (!(await checkPermission(interaction))) return true;

    if (
    interaction.customId !== "edit_card_name" &&
    interaction.customId !== "edit_card_character" &&
    interaction.customId !== "edit_card_category" &&
    interaction.customId !== "edit_card_tags" &&
    interaction.customId !== "edit_card_image"
) return false;

    if (interaction.customId === "edit_card_character") {

    const modal = new ModalBuilder()
        .setCustomId("edit_card_character_modal")
        .setTitle("Edit Character");

    const input = new TextInputBuilder()
        .setCustomId("new_character")
        .setLabel("New Character")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    await interaction.showModal(modal);

    return true;

}

    if (interaction.customId === "edit_card_category") {

    const modal = new ModalBuilder()
        .setCustomId("edit_card_category_modal")
        .setTitle("Edit Category");

    const input = new TextInputBuilder()
        .setCustomId("new_category")
        .setLabel("New Category")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    await interaction.showModal(modal);

    return true;

}

    if (interaction.customId === "edit_card_tags") {

    const modal = new ModalBuilder()
        .setCustomId("edit_card_tags_modal")
        .setTitle("Edit Card Tags");

    const input = new TextInputBuilder()
        .setCustomId("new_tags")
        .setLabel("Tags (comma separated)")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    await interaction.showModal(modal);

    return true;

}

    if (interaction.customId === "edit_card_image") {

    const modal = new ModalBuilder()
        .setCustomId("edit_card_image_modal")
        .setTitle("Edit Card Image");

    const input = new TextInputBuilder()
        .setCustomId("new_image")
        .setLabel("New Image URL")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    await interaction.showModal(modal);

    return true;

}

    const modal = new ModalBuilder()
        .setCustomId("edit_card_name_modal")
        .setTitle("Edit Card Name");

    const input = new TextInputBuilder()
        .setCustomId("new_name")
        .setLabel("New Card Name")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    await interaction.showModal(modal);

    return true;

};

module.exports.customIdPrefixes = ["edit_card_name", "edit_card_character", "edit_card_category", "edit_card_tags", "edit_card_image"];
