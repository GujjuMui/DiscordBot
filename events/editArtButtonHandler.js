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
    ![
        "edit_art_name",
        "edit_art_category",
        "edit_art_tags",
        "edit_art_image"
    ].includes(interaction.customId)
) return false;

    if (interaction.customId === "edit_art_category") {

    const modal = new ModalBuilder()
        .setCustomId("edit_art_category_modal")
        .setTitle("Edit Artwork Category");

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
    
    if (interaction.customId === "edit_art_tags") {

    const modal = new ModalBuilder()
        .setCustomId("edit_art_tags_modal")
        .setTitle("Edit Artwork Tags");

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

    if (interaction.customId === "edit_art_image") {

    const modal = new ModalBuilder()
        .setCustomId("edit_art_image_modal")
        .setTitle("Edit Artwork Image");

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
        .setCustomId("edit_art_name_modal")
        .setTitle("Edit Artwork Name");

    const input = new TextInputBuilder()
        .setCustomId("new_name")
        .setLabel("New Artwork Name")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(input)
    );

    await interaction.showModal(modal);

    return true;

};

module.exports.customIdPrefixes = ["edit_art_name", "edit_art_category", "edit_art_tags", "edit_art_image"];
