# Build in public

Folio is built in public: the repo, the decisions, the failures and the numbers.

## What we publish

- The repository, its specs and its CI results.
- A daily devlog in `docs/devlog/`.
- Milestone posts: first stroke, first OCR, first Windows build, first latency measurement.
- Honest numbers: pointer-to-paint p95, dropped frames, test counts, bundle size.
- Decisions and reversals, with the reason.

## What we do not publish

- API keys, tokens, personal data, private vault content.
- Screenshots containing real notes or names.
- Claims that CI has not proven.
- AI transcripts. Publish the outcome, not the prompt log.

## Cadence

- **Every day:** a short devlog entry in `docs/devlog/`, even a few lines. The trail matters more than the polish.
- **On merge:** one short post per significant change, with a screenshot or a number.
- **On failure:** a short note when a decision is reversed. It builds trust faster than a polished launch.

## Channels

Start with two, not five:

1. GitHub: repo, issues, releases, discussions.
2. One social channel where the audience already is. Pick X or LinkedIn, not both at the start.

Cross-post each devlog entry. Keep the canonical version in the repo.

## First posts

1. "I am building a handwriting notebook for Linux and Windows because the existing tools pick one
   platform or one cloud."
2. "The shell decision is deferred: Tauri on Linux uses WebKitGTK. I will measure pointer-to-paint
   before choosing."
3. "The free factory: OpenSpec, OpenCode, OpenHands and GitHub Actions. No subscription."
4. "First latency number on a 4K X1 with an XP-Pen Deco LW."

## Metrics

Track only what the product cares about:

- pointer-to-paint p95 at 3840x2160;
- dropped frames during continuous writing;
- cold start;
- test count and CI duration;
- OCR character error rate on a fixed sample page.

Do not track vanity stars in the devlog. Mention them only when they explain something.
