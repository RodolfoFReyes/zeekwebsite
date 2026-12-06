# Coach Zeek | POWR Athletics

Website for Coach Zeek and POWR Athletics, live at https://powrathlete.com.

A single static page: `index.html` plus the photos and video in `assets/`. No build step.
Hosted on GitHub Pages at powrathlete.com, deployed by the **Deploy site** workflow
(`.github/workflows/deploy.yml`).

To update the site, edit `index.html` or swap files in `assets/`, then commit and push to `main`.
The workflow republishes within a minute or two (see the Actions tab).

## Instagram feed

The "Latest from @zeekbrawler" section near the bottom of the page shows Zeek's recent posts.
It stays hidden until there are posts to show.

**How it works:** every deploy, and every 6 hours, the Deploy site workflow uses an Instagram token
(a repository secret) to fetch the latest posts. It copies their images, because Instagram's own image
links expire after a few days, and publishes them with the site. The page loads `assets/instagram-feed.js`, which
renders the carousel from `instagram/feed.json`.

- **Nothing Instagram-related is ever committed.** The feed and images are built during the deploy and go
  straight to GitHub Pages. When Zeek deletes a post, it disappears from the site on the next run and leaves no
  copy in the repo or its history. (`instagram/` is git-ignored so a local test can't be committed by accident.)
- The token is never in the page or the repo.
- If Instagram can't be reached (or the token has expired), the deploy keeps the posts that are already live, and
  the run is marked as failed so GitHub emails you.
- Scheduled runs only redeploy when the posts actually changed.

### One-time setup

Meta app: **POWRIntegration** (App ID 1839633957081801), owned by a business portfolio,
in Development mode. It uses the **Instagram API with Unified Login**. Newly created Meta apps can't use the
older "Instagram Login" setup.

1. **Instagram account:** must be a Business or Creator account.
2. **Configuration** (app dashboard → Use cases → Manage messaging & content on Instagram → Customize →
   API setup with Unified login): the configuration's permissions are trimmed to `instagram_basic` (reads
   profile and posts) and `instagram_manage_messages` (Meta always includes it; the feed never uses it).
   No ads, publishing or comment permissions.
3. **Tester:** under *Generate access tokens → Add account*, invite the Instagram account as an Instagram Tester.
   The account owner accepts it in Instagram on the web: *Settings → Website permissions → Apps and websites →
   Tester invites*.
4. **Token:** *Generate token*. The account owner signs in themselves and shares the Instagram account.
   **Leave "Allow access to messages" off:** with it off, the token can't touch DMs. The token never expires.
   **Remote option** (the owner isn't with you): in the configuration step, save the Redirect URL
   `https://powrathlete.com/`, and add `powrathlete.com` under *App settings → Basic → App domains*. Send the
   owner the **Login URL** shown there. After approving, they land on powrathlete.com with `?code=...` in the
   address bar and send you that address (it works once, for 1 hour, and is useless without the app secret).
   Then run `bash scripts/connect-instagram.sh`: it swaps the code for the token and saves it as the secret
   without ever showing it.
5. **Secret:** repo *Settings → Secrets and variables → Actions* → `IG_ACCESS_TOKEN` = the token.
   If the token covers more than one Instagram account, also add a repository **variable** `IG_USERNAME`.
6. **Pages source:** repo *Settings → Pages → Build and deployment → Source: GitHub Actions*
   (one-time switch from "Deploy from a branch"). The custom domain stays as it is.

Every run logs the token's permissions and warns if it has more than the feed needs.

### Maintenance

- The token doesn't expire, but it stops working if the app is removed from the account's business portfolio,
  the Instagram account moves to another portfolio, or the tester role is removed. Runs then fail with
  "token is invalid or was revoked": repeat step 4 and update the secret. The site keeps the last posts meanwhile.
- **To revoke access** at any time: remove the tester in the app dashboard (App roles), or the account owner
  removes the app in Instagram (*Settings → Website permissions → Apps and websites*).
- Local preview with sample posts: `node scripts/instagram-feed.mjs --mock`, then serve the folder
  (for example `python3 -m http.server`) and delete `instagram/` afterwards (it's git-ignored either way).
- **Collab posts** that someone else created and Zeek accepted are included, mixed in by date (`IG_HIDE` works on them too).
- **Trial reels** are skipped automatically (reels not shared to the feed). To hide any other post, add a repository
  **variable** `IG_HIDE` with the post's code (the part after `/p/` or `/reel/` in its link); separate several with
  commas. It disappears on the next run. Logs only ever show counts, never which posts were hidden.
- Layout options are attributes on `<instagram-feed>` in `index.html`: `limit` (posts), `slides-per-view`,
  `autoplay` (ms per post), `curve` (0–1); card shape and colors are the `--ig-*` variables in the page's `<style>`.
- Pull requests run the build and fetch posts as a test, without deploying.
