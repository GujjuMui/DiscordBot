const { PermissionsBitField } = require("discord.js");

/**
 * Discord permission flags considered dangerous for role assignment.
 * A role carrying any of these must never be self-granted (verify
 * button, self-roles, tryout pass) or mass-granted (/giverole)
 * without an administrator deliberately assigning it by hand.
 *
 * CreateInstantInvite and ManageThreads are deliberately NOT in
 * this list: they are ordinary member permissions that servers
 * routinely grant their member/clan roles (FATE-SF's Members and
 * clan roles carry both). Listing them broke verification and
 * tryout-pass role grants entirely (2026-12-12) without adding
 * meaningful protection — invite links and thread management are
 * visible, revocable, and already governed by server settings.
 */
const dangerousPermissions = [
    PermissionsBitField.Flags.Administrator,
    PermissionsBitField.Flags.ManageGuild,
    PermissionsBitField.Flags.ManageRoles,
    PermissionsBitField.Flags.ManageChannels,
    PermissionsBitField.Flags.ManageWebhooks,
    PermissionsBitField.Flags.ManageMessages,
    PermissionsBitField.Flags.ManageEvents,
    PermissionsBitField.Flags.ManageGuildExpressions,
    PermissionsBitField.Flags.ManageEmojisAndStickers,
    PermissionsBitField.Flags.ManageNicknames,
    PermissionsBitField.Flags.BanMembers,
    PermissionsBitField.Flags.KickMembers,
    PermissionsBitField.Flags.ModerateMembers,
    PermissionsBitField.Flags.MentionEveryone,
    PermissionsBitField.Flags.ViewAuditLog,
    PermissionsBitField.Flags.MoveMembers,
    PermissionsBitField.Flags.MuteMembers,
    PermissionsBitField.Flags.DeafenMembers
];

module.exports = dangerousPermissions;
