# Intervals

An active / break timer you install from the browser. It keeps beeping while the phone is locked.

It works by rendering the whole workout as one audio track (silence with beeps in the right places) and
playing it like a podcast. The on-screen countdown reads its position from that track, so they never drift apart.

## Publish on GitHub Pages

1. Create a public GitHub repository and upload everything in this folder.
2. In the repository, open **Settings > Pages**. Under **Deploy from a branch**, choose `main` and `/ (root)`, then save.
3. After a minute or so, open `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/` on your phone.
4. iPhone (Safari): **Share > Add to Home Screen**. Android (Chrome): **menu > Add to Home screen > Install**.
5. Open it from the home screen, choose **Lock test (1 min)**, tap Start and lock the phone.

## Limits

- iPhone needs iOS 15.4 or later. iOS 26.0 and 26.1 had an Apple bug that muted home-screen apps, so use 26.2 or later.
- Starting a workout normally pauses music from other apps.
- Swiping the app away stops the beeps. A phone call pauses the workout; tap Resume afterwards.

## Sounds

Three ticks count down to each change. Rising tones mean active, falling tones mean break, four rising tones mean finished.
