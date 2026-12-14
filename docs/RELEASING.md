# Releasing TReader (Android APK via GitHub Releases + Obtainium)

The workflow in `.github/workflows/android.yml` does all of the building. You only
set things up once.

| Trigger | What it builds | Where it goes |
| --- | --- | --- |
| Pull request | Debug APK (no secrets needed) | Workflow run artifact only |
| Push to `main` | Signed release APK, version `X.Y.Z-nightly.N` | Pre-release tagged `vX.Y.Z-nightly.N` (newest 5 kept) |
| Push tag `vX.Y.Z` | Signed release APK, version `X.Y.Z` | Normal (latest) release `vX.Y.Z` |

`X.Y.Z` comes from `package.json`. `versionCode` is the workflow run number, so it
always goes up, which Android needs before it will install an update. APKs are
arm64 only.

## 1. Create the signing keystore (once)

Every update must be signed with the **same key**, or Android will refuse to
install it over the old one. Make the key once, and back it up (password manager
or similar). If you lose it, you have to uninstall and reinstall the app.

You need a JDK for `keytool` (any JDK 17+, or the one bundled with Android Studio).

```sh
keytool -genkeypair -v \
  -keystore treader-release.jks \
  -alias treader \
  -keyalg RSA -keysize 4096 \
  -validity 10000 \
  -storetype PKCS12
```

It asks for a password and some name fields (anything is fine). With PKCS12 the
key password is the same as the keystore password.

**Never commit the `.jks` file.** `.gitignore` already blocks `*.jks`.

## 2. Add the four GitHub secrets (once)

Turn the keystore into one line of base64:

```sh
# Linux
base64 -w0 treader-release.jks > keystore.b64
# macOS
base64 -i treader-release.jks -o keystore.b64
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("treader-release.jks")) | Out-File -NoNewline keystore.b64
```

Then in GitHub go to **Settings → Secrets and variables → Actions → New repository
secret** and add:

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | contents of `keystore.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | the password you chose |
| `ANDROID_KEY_ALIAS` | `treader` |
| `ANDROID_KEY_PASSWORD` | the same password |

Or with the GitHub CLI, from the folder holding the files:

```sh
gh secret set ANDROID_KEYSTORE_BASE64 < keystore.b64
gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS --body treader
gh secret set ANDROID_KEY_PASSWORD
```

Delete `keystore.b64` afterwards. Keep the `.jks` backup.

Also check **Settings → Actions → General → Workflow permissions** allows
"Read and write permissions" (the workflow asks for `contents: write` to create
releases; some org/repo defaults block it).

## 3. Cut builds

- **Nightly:** merge or push to `main`. A pre-release appears a few minutes later.
- **Stable:** bump `"version"` in `package.json` (e.g. `0.2.0`), commit to `main`, then
  `git tag v0.2.0 && git push origin v0.2.0`. The workflow refuses a tag that doesn't
  match `package.json`.

## 4. Install and track with Obtainium (on the phone)

1. Install Obtainium from its GitHub releases or F-Droid, and allow it to
   install apps when Android asks ("Install unknown apps").
2. In Obtainium tap **Add App** and paste `https://github.com/bradmeintjes/treader`.
3. To follow nightlies (recommended while building), turn on
   **Include prereleases** in the GitHub options before you tap Add. Leave it off to
   get only tagged `vX.Y.Z` releases.
4. Tap **Add**, then **Install**. Obtainium checks for updates in the background
   and notifies you when a new APK is up.

Only one APK is attached per release, so no APK filter is needed. The app's
version string matches the release tag (minus the `v`), so Obtainium's version
detection works as is.

## Local builds

Needs Node 24+, JDK 21 and the Android SDK (Android Studio installs it).

```sh
npm ci
npm run android:sync          # vite build + cap sync android
npx cap open android          # open in Android Studio, or:
cd android && ./gradlew assembleDebug
```
