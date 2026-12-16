# Releasing

Every release shows an update prompt in every installed copy of MARS, so **merging and releasing are separate steps.**
MARS uses [trunk-based development](https://trunkbaseddevelopment.com/) and [releases from trunk](https://trunkbaseddevelopment.com/release-from-trunk):
everything is merged into `main`, and a release is a tag (`v1.x.y`) on a commit of `main`.

## Branches

| Branch | What it holds | How changes get in |
| --- | --- | --- |
| `main` | The trunk. All changes. Its tip may be ahead of the latest release. | Pull requests (`gh pr create --base main`) |
| Short-lived branches | One pull request's worth of work. Deleted after merging. | Branched from `main` |

There are no long-lived branches (no `dev`, no release branches). The released code is whatever the release tag points to.

## Keep `main` releasable

Any commit on `main` may become the next release, so:

- Merge only when CI passes (type check, tests, Windows package build).
- Don't merge a user-visible feature that is half done. Finish it in its branch, or ship it turned off by default (for example, behind a setting).

## When to release

Pull requests do not bump the version. Changes collect on `main` until a release is cut, and only at these points:

| Bump | When | Example |
| --- | --- | --- |
| minor `1.x.0` | The changes since the last release **fit a one-line summary**. At most once a week. | `v1.19.0 Year view, tidier layout` |
| patch `1.x.y` | A released version is **broken**: the app won't start, records are lost, or updates fail. Release right away. Only the fix ships (see [Fixing a broken release](#fixing-a-broken-release)). | `v1.14.1 Fix folder permissions on install` |
| major `x.0.0` | Older versions can no longer read the saved records. | |

Changes users can't see — docs, CI, tests, refactoring — don't get a release of their own. They ship with the next one.

To see what has collected since the last release:

```sh
git fetch origin
git log $(git describe --tags --abbrev=0 origin/main)..origin/main --oneline
```

If the only summary you can write is "various fixes", it's not time to release yet.

## How to release

1. Open one pull request to `main` that prepares the release. It holds exactly two things:
   - the version in `package.json` and `package-lock.json` (`npm version 1.19.0 --no-git-tag-version`)
   - an entry for that version at the top of `CHANGELOG.md`

   Title it `v1.19.0 One-line summary`.
2. Merge it, then run `npm run release` on that commit of `main`. The script:
   1. checks that it runs on a clean commit identical to `origin/main`, that the version was bumped, and that `CHANGELOG.md` has an entry for it — and stops before building if not;
   2. builds and uploads a **draft** release, which creates the tag (installed apps don't see drafts);
   3. checks the build output and the uploaded draft;
   4. publishes the release with the title and notes from `CHANGELOG.md`;
   5. checks the published release from the URL installed apps use.

`npm run verify-release` runs the checks from step 1 and checks the build output in `dist/`, without uploading anything. `npm run verify-release -- --published` runs the checks from step 5.

## Fixing a broken release

Fix forward on `main`, as trunk-based development recommends ([Branch for release](https://trunkbaseddevelopment.com/branch-for-release)):

1. Branch from `main`, reproduce the bug, fix it with a test, and open a pull request to `main`.
2. Check what else has collected on `main` since the last release (the `git log` above).
   - **Nothing user-visible:** put a **patch** bump and a `CHANGELOG.md` entry in the same pull request, merge it, and run `npm run release`.
   - **Unreleased user-visible changes:** they would ship with the fix, so this is not a patch. Make it a **minor** release that names the fix and those changes in its summary — only if `main` is releasable as it is. Otherwise, finish or turn off those changes first.

MARS does not cut release branches from tags. `npm run release` only releases code identical to `origin/main`.

## Writing the release notes

```md
## v1.19.0 Year view, tidier layout

- Add a year view
- Tidy the top bar in narrow windows
- Remove keyboard shortcuts
```

- The summary on the heading line is what shows next to the version in the release list and on link cards. Keep it to the one or two biggest changes, about 40 characters.
- Describe changes users can see. "Refactoring" or "bug fixes" alone is not a description.
- The list below the heading is optional. If present, it follows the summary in the release body.

## References

- [Trunk-Based Development](https://trunkbaseddevelopment.com/) — [Release from trunk](https://trunkbaseddevelopment.com/release-from-trunk), [Branch for release](https://trunkbaseddevelopment.com/branch-for-release)
- [Semantic Versioning](https://semver.org/)
