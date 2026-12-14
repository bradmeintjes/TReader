# Releasing TReader

`.github/workflows/android.yml` does all of the building.

| Trigger | What it builds | Where it goes |
| --- | --- | --- |
| Pull request | Debug APK | Workflow run artifact only |
| Push to `main` | Signed release APK, version `X.Y.Z-nightly.N` | Pre-release `vX.Y.Z-nightly.N` (newest 5 kept) |
| Push tag `vX.Y.Z` | Signed release APK, version `X.Y.Z` | Latest release `vX.Y.Z` |

`X.Y.Z` comes from `package.json`. `versionCode` is the workflow run number, so it
always goes up. APKs are arm64 only.

## Cut a build

- **Nightly:** merge or push to `main`. A pre-release appears a few minutes later.
- **Stable:** bump `"version"` in `package.json` (for example `0.2.0`), commit to
  `main`, then `git tag v0.2.0 && git push origin v0.2.0`. The workflow refuses a
  tag that doesn't match `package.json`.

## Signing

Release APKs are signed with the keystore stored in four repository secrets:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and
`ANDROID_KEY_PASSWORD`. Every update must use the same key, so keep the `.jks`
backup safe. If it is lost, the app has to be uninstalled and reinstalled. Never
commit the `.jks` file (`.gitignore` blocks `*.jks`).

## Install with Obtainium

In Obtainium, tap **Add App**, paste `https://github.com/bradmeintjes/treader`,
turn on **Include prereleases** to follow nightlies, then tap **Add** and
**Install**. Obtainium checks for new APKs in the background.

## Local Android build

```sh
npm ci
npm run android:sync
npx cap open android          # Android Studio, or:
cd android && ./gradlew assembleDebug
```
