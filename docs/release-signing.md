# Release signing for app updates (D2 Nexus)

Since 0.11 D2 Nexus installs an update **only** if the downloaded file carries a valid
Ed25519 signature made with the GhostNode release key. The check is done by the app itself and
does not depend on Windows code signing (the D2 Nexus files are not Authenticode-signed yet).

## How it works

- Every release file (`D2-Nexus-<ver>-Setup.exe`, `-portable.exe`, AppImage, tar.gz)
  gets a companion file `<file>.sig` (small JSON).
- The signature covers `ghostnode-update-v1`, the app id (`d2-nexus`), the version, the file
  name, the size and the SHA-256 of the file. A file from an older release can therefore not be
  passed off as a newer version.
- CI signs in the release job with `scripts/update-sign.js`, using the private key
  from the GitHub secret **`UPDATE_SIGNING_KEY`**. The key is only passed to that one step.
- The app pins the public key in `backend/updsig.js` (`UPDATE_PUBKEY`). Before
  installing it downloads `<file>.sig`, then the file, checks size, SHA-256, version, name and
  signature, and deletes the file and refuses the update if anything does not match (Windows setup/portable and the Linux AppImage).
- Releases without `.sig` are not offered for automatic install.
- CI fails (`node scripts/update-sign.js --check` in the test job) as long as `UPDATE_PUBKEY`
  is still the placeholder, and the signing step fails if the secret is missing or does not
  belong to the pinned public key. A broken setup therefore never produces a release the apps
  would reject.

## One-time setup (owner)

Do this on your own computer, not in CI and not in a shared folder. Never commit the private key.

1. Create the key pair (OpenSSL 1.1.1 or newer):

   ```sh
   openssl genpkey -algorithm ed25519 -out update-signing.pem
   openssl pkey -in update-signing.pem -pubout
   ```

   The second command prints the public key. The middle line (60 characters, starts with
   `MCowBQYDK2VwAyEA`) is what the app needs. Alternatively:

   ```sh
   node scripts/update-sign.js --pub update-signing.pem
   ```

2. Store the private key as a repository secret (GitHub → Settings → Secrets and variables →
   Actions → New repository secret), name **`UPDATE_SIGNING_KEY`**, value = the complete content
   of `update-signing.pem` including the `-----BEGIN PRIVATE KEY-----` lines. With the GitHub CLI:

   ```sh
   gh secret set UPDATE_SIGNING_KEY -R ghostnode-labs/d2_nexus < update-signing.pem
   ```

3. Put the public key into `backend/updsig.js`:

   ```js
   const UPDATE_PUBKEY = 'MCowBQYDK2VwAyEA…';   // your 60-character line
   ```

   and commit that change (the public key is not secret).

4. Keep `update-signing.pem` offline (password manager or an encrypted USB stick), then delete
   the working copy. If it is ever lost, create a new pair and pin the new public key – installed
   apps then need one manual update (download from the release page), because they only trust
   the old key.

VRC Nexus uses the same format (`app` = `vrc-nexus`) with its own pinned key; you may use the same
key pair for both repositories or a separate one.

## Optional hardening

- Put `UPDATE_SIGNING_KEY` into a GitHub **environment** (for example `release`) with required
  reviewers and add `environment: release` to the `release` job; every release then needs a manual
  approval.
- Turn on branch protection for `main` and require 2FA in the organization.

## Releases are built only from

- `main` and
- tags `v*`.

Pushes to any other branch (`backup/**` and helper branches) do not run the release workflow, and a
manual "Run workflow" on another branch skips all jobs.
