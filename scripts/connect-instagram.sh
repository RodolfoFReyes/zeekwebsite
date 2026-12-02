#!/usr/bin/env bash
# Connects an Instagram account to the site feed without sharing passwords.
#
# 1. The account owner opens the app's Unified Login "Login URL" (app dashboard →
#    Use cases → Instagram → Customize → API setup with Unified login), signs in,
#    picks their business portfolio and Instagram account, and approves.
# 2. They land on https://powrathlete.com/?code=... and send you that full address
#    (within 1 hour; the code works once and is useless without the app secret).
# 3. Run:  bash scripts/connect-instagram.sh
#    Paste the address, then the app secret (App settings → Basic → App secret; input is hidden).
#    The token is saved straight into the IG_ACCESS_TOKEN repository secret and never shown.
#
# Needs: curl, python3, and the GitHub CLI (gh) signed in with access to the repo.

set -euo pipefail

APP_ID="1839633957081801"                  # POWRIntegration (not a secret)
REDIRECT_URI="https://powrathlete.com/"     # must match the Redirect URL saved in the app
REPO="RodolfoFReyes/zeekwebsite"
API="https://graph.facebook.com/v27.0"

read -rp "Paste the full address they sent you: " ADDRESS
CODE=$(python3 -c 'import sys, urllib.parse as u; print(u.parse_qs(u.urlparse(sys.argv[1]).query).get("code", [""])[0])' "$ADDRESS")
if [ -z "$CODE" ]; then
  echo "That address has no ?code= in it. Ask them to copy the full address after approving." >&2
  exit 1
fi

read -rsp "App secret (hidden): " SECRET; echo
if [ -z "$SECRET" ]; then echo "No app secret entered." >&2; exit 1; fi

# Parameters go through env and stdin, so the secret never appears in a command line.
RESPONSE=$(APP_ID="$APP_ID" REDIRECT_URI="$REDIRECT_URI" SECRET="$SECRET" CODE="$CODE" python3 -c '
import os, urllib.parse as u
print(u.urlencode({k.lower(): os.environ[v] for k, v in [("client_id", "APP_ID"), ("redirect_uri", "REDIRECT_URI"), ("client_secret", "SECRET"), ("code", "CODE")]}), end="")
' | curl -sS --get --data @- "$API/oauth/access_token")
unset SECRET

TOKEN=$(python3 -c 'import sys, json; print(json.loads(sys.stdin.read() or "{}").get("access_token", ""))' <<<"$RESPONSE")
if [ -z "$TOKEN" ]; then
  MESSAGE=$(python3 -c 'import sys, json; d = json.loads(sys.stdin.read() or "{}"); print(d.get("error", {}).get("message", "no token in the response"))' <<<"$RESPONSE")
  echo "Meta didn't return a token: $MESSAGE" >&2
  echo "Nothing was changed. Codes expire after 1 hour and work once; if needed, have them open the login link again." >&2
  exit 1
fi

# Show which account(s) the token covers, so you can confirm it's the right one.
ACCOUNTS=$(printf 'fields=username&access_token=%s' "$TOKEN" | curl -sS --get --data @- "$API/me/assigned_instagram_accounts" \
  | python3 -c 'import sys, json; print(", ".join("@" + a.get("username", "?") for a in json.load(sys.stdin).get("data", [])) or "none")')
echo "Token covers: $ACCOUNTS"
read -rp "Save it as IG_ACCESS_TOKEN for $REPO? [y/N] " OK
if [ "$OK" != "y" ] && [ "$OK" != "Y" ]; then echo "Not saved."; exit 0; fi

printf %s "$TOKEN" | gh secret set IG_ACCESS_TOKEN --repo "$REPO"
unset TOKEN
echo "Saved. Next: have them switch off Instagram → Settings → Messages and story replies → Message controls → Connected tools → Allow access to messages."
