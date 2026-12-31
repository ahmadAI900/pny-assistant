# Security Policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

- **GitHub private vulnerability reporting (preferred):** [open a draft advisory](https://github.com/ahmadAI900/pny-assistant/security/advisories/new). Only the maintainers see it, and the fix and advisory can be prepared in the same place.
- If the problem is in code inherited from upstream and not specific to this fork, you can also report it to [Locally Uncensored](https://github.com/PurpleDoubleD/locally-uncensored/security/policy).

Please include what is affected (version, platform, feature), the steps to reproduce, what an attacker gains, and a fix if you have one.

PNY Assistant is maintained by a small team, so response times are best effort. We disclose in coordination with you: the advisory is published once a fix is out, and you are credited unless you ask us not to.

## Supported versions

| Version | Security fixes |
|---|---|
| Latest release (see [Releases](https://github.com/ahmadAI900/pny-assistant/releases/latest)) | Yes |
| Any older release | No, the fix is the update |

There is **no automatic update channel** in this fork. Updates are manual downloads from [Releases](https://github.com/ahmadAI900/pny-assistant/releases); watch the repository to be notified of new releases.

## In scope

The Windows desktop app built from this repository, the phone connection to it, and the release downloads:

- **Chat and agent output:** model output or a fetched page that runs script in the app (XSS), or makes a tool run without the confirmation the app promises
- **File access:** path traversal or writes outside the folders a feature is meant to touch
- **Local bridges and APIs:** the ComfyUI bridge, the PNY Engine and the Local API answering a web page or another user on the machine when they should not, or running commands nobody asked for
- **Remote Access:** auth bypass, pairing code or passcode brute force, chat dispatch by an unpaired device, over the home network or the Cloudflare tunnel
- **Computer control (PNYdive) and Voice:** an action without the promised confirmation, a way around the apps that are off limits, audio that leaves the device in local mode
- **Release integrity:** an installer asset on this repository's releases that does not match its published `SHA256SUMS.txt`
- **Dependencies:** a known vulnerability in an npm, Cargo or Python package we ship that is reachable in the app

## Out of scope

- Vulnerabilities in Ollama, ComfyUI, LM Studio or other backends themselves (please report them to their maintainers)
- The hosted LU Cloud service at lu-labs.ai (shown as “PNY Cloud” in the app); it is operated by the upstream project, not by this fork
- Vulnerabilities that exist only in the upstream project and are identical in upstream (report those [upstream](https://github.com/PurpleDoubleD/locally-uncensored/security/policy))
- Attacks that need physical access to an unlocked machine or an account that already has admin rights
- Social engineering, spam, denial of service through sheer volume
- Antivirus false positives (see below)

## How this fork is built and checked

- Pull requests and pushes run typecheck, lint and the frontend build in GitHub Actions (`.github/workflows/checks.yml`).
- The release installer is built from the tagged source with `npm run tauri:build` (Windows, x64) and published by hand with its SHA-256 checksums in `SHA256SUMS.txt`.
- The installer is **not code-signed**. Verify your download before running it:

```powershell
Get-FileHash .\PNY-Assistant_0.1.0_x64-setup.exe -Algorithm SHA256
# compare with SHA256SUMS.txt from the same release
```

- AGPL-3.0 means you can always build it yourself: `npm ci && npm run tauri:build` (see [CONTRIBUTING.md](CONTRIBUTING.md)).

There has not been an independent security audit of this fork or of the upstream project.

## Antivirus & browser false positives

Some antivirus engines and Microsoft SmartScreen flag the Windows installer as suspicious or as a generic trojan. This is a **false positive** caused by heuristics:

1. **The installer is not Authenticode-signed**, so reputation-based checks start at zero trust. Windows shows *"Windows protected your PC"* — click **More info → Run anyway**, after checking the SHA-256.
2. **The app downloads and runs other binaries on first use** (Ollama, ComfyUI, model files, Python), which resembles the behaviour of a dropper even though every download path is open source and visible in `src-tauri/src/commands/`.
3. **NSIS is a commonly flagged installer format** because malware families have used it in the past.

What you can do:

- **Verify the source:** download only from the [Releases page](https://github.com/ahmadAI900/pny-assistant/releases) of this repository.
- **Verify the SHA-256** against `SHA256SUMS.txt` attached to the same release.
- **Submit the false positive** to your antivirus vendor if it quarantines the file.
- **Build it yourself** from source if you want a binary compiled on your own machine.
