// Commands gated centrally in index.js by checkAdminPermission
// (bot owner or Discord Administrator), on top of each command's
// own default-member-permissions. The runtime gate matters
// because default member permissions are only a default: a guild
// admin can re-grant a command to any role in Integrations, and
// without this list that grant would be the only check.
//
// Every name here must be a real command — a typo silently
// disables the gate for the intended command (this list once
// said "removelink", which does not exist, leaving /deletelink
// ungated and usable from DMs).
module.exports = [

    "deletecard",
    "deleteart",
    "diagnostics",
    "deletelink",

    // Admin setup commands (previously default-permissions only)
    "clan",
    "verification",
    "setup",
    "servermap",
    "refreshgallery"

];
