# Security
Please report a security problem privately: open the **Security** tab of this repository and choose **Report a vulnerability**. Do not write it in a public issue.

Only the newest version gets fixes. Official downloads are on this repository's release page and on ftfxtechsolutions.com. If a file's SHA-256 is different from the one on the release page, do not open it.

## How the app protects itself
- **It notices changes.** The app file is sealed: if one byte is different, the app does not open. The Windows scripts beside it are compared with their fingerprints before every use.
- **No side doors.** The finished app cannot be started for remote control or debugging, and it cannot be used to run other code.
- **The pages have no power.** They run in a sandbox, cannot load code from the internet, and can only ask for a fixed list of actions. Every request is checked, and only things the app itself found can be changed.
- **Administrator rights only when needed,** for one action at a time, and Windows asks you first.
- **Drivers** come only from Microsoft's Windows Update or from your maker's own program. Windows checks their signature.
- **The build is public.** Every release is made by GitHub from this code, with a signed record you can check: `gh attestation verify <file> --repo Ftfx159/resource-os`

What it cannot do: this is open source, so anyone can read the code, and that is on purpose. A harmful program that already runs on a PC with your rights can replace any app, this one too. No app is safe from everything.
