# TReader

A personal ereader for Android. It reads EPUB, PDF, MOBI, AZW3, FB2 and CBZ,
remembers your place, and can download books from a direct link or a magnet link.

It is a Svelte 5 + TypeScript app built with Vite and wrapped with Capacitor for
Android. Each push to `main` publishes a signed APK on GitHub Releases, which
[Obtainium](https://github.com/ImranR98/Obtainium) installs and keeps updated.

The app is being built in milestones; right now it is a placeholder screen.

- Plan, decisions and milestones: [TReader: plan](https://claude.ai/artifact/AQqK6Q2mVvJMipfC9XZwaw)
- Screen mockups: [TReader mockups](https://claude.ai/artifact/Fw6ZALiLBKQUNKXEe8Y38Q)
- Builds, releases and installing: [docs/RELEASING.md](docs/RELEASING.md)

## Develop

Needs Node 24+. Android builds also need JDK 21 and the Android SDK.

```sh
npm install
npm run dev            # web dev server
npm run check          # type check
npm run build          # production web build into dist/
npm run android:sync   # web build + copy into the Android project
```
