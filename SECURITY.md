# Security

Please report a vulnerability privately through
[GitHub's private vulnerability reporting](https://github.com/chrisg32/orca-plaintasks/security/advisories/new)
rather than in a public issue.

The plugin runs in Orca's sandboxed editor frame. It asks Orca for one permission, reading and
changing its own settings, and it never makes network requests. Reports about anything that could
let a `.todo` file run code, reach the network, or change files other than the one open are most
welcome.

Only the latest release is supported.
