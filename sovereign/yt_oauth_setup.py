#!/usr/bin/env python3
"""YouTube OAuth for thumbnail rotation — the guided one-time setup.

thumbnails.set refuses API keys; it needs an OAuth token from the channel
OWNER. This script turns that into three steps you run once, then paste one
value into GitHub. No secrets ever touch this repo.

  1. python3 sovereign/yt_oauth_setup.py steps
       -> the exact Google Cloud Console clicks (5 minutes)

  2. python3 sovereign/yt_oauth_setup.py auth-url --client-id CLIENT_ID
       -> prints the URL; open it, approve, land on localhost (page may not
          load — that is fine), copy the WHOLE address bar URL

  3. python3 sovereign/yt_oauth_setup.py exchange \
         --client-id CLIENT_ID --client-secret SECRET \
         --redirect-url "http://localhost:8765/?code=...&..."
       -> prints the three `gh secret set` commands, ready to run

Exit codes: 0 ok · 1 exchange failed · 2 bad arguments.
"""
import argparse
import json
import sys
import urllib.parse
import urllib.request

SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REDIRECT = "http://localhost:8765/"

STEPS = """\
YouTube thumbnails.set — OAuth setup (one time, ~5 minutes)
============================================================
1. Open https://console.cloud.google.com/ and create a project (any name).
2. APIs & Services -> Library -> search "YouTube Data API v3" -> ENABLE.
3. APIs & Services -> OAuth consent screen ->
     User type: External -> app name anything -> add your Google account
     as a TEST USER (this keeps it in testing mode, which is enough).
4. APIs & Services -> Credentials -> CREATE CREDENTIALS -> OAuth client ID ->
     Application type: Desktop app -> CREATE.
5. Copy the Client ID and Client Secret, then run:

     python3 sovereign/yt_oauth_setup.py auth-url --client-id PASTE_ID
     # open the URL in the browser signed in as the CHANNEL owner,
     # approve, then copy the whole address-bar URL and run:

     python3 sovereign/yt_oauth_setup.py exchange \\
         --client-id PASTE_ID --client-secret PASTE_SECRET \\
         --redirect-url "PASTE_THE_WHOLE_REDIRECT_URL"

   It prints ready-to-run `gh secret set` commands for:
     YT_CLIENT_ID · YT_CLIENT_SECRET · YT_REFRESH_TOKEN
6. After that, thumbab.py rotate works from CI: it exchanges the refresh
   token for a fresh access token on every run — no browser again.
"""


def main(argv=None):
    ap = argparse.ArgumentParser(description="mint YouTube OAuth secrets for thumbnail rotation")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("steps", help="print the console walkthrough")

    u = sub.add_parser("auth-url", help="print the Google consent URL")
    u.add_argument("--client-id", required=True)

    x = sub.add_parser("exchange", help="trade the redirect URL for secrets")
    x.add_argument("--client-id", required=True)
    x.add_argument("--client-secret", required=True)
    x.add_argument("--redirect-url", required=True,
                   help="the whole localhost URL from the address bar")

    a = ap.parse_args(argv)

    if a.cmd == "steps":
        print(STEPS)
        return 0

    if a.cmd == "auth-url":
        q = urllib.parse.urlencode({
            "client_id": a.client_id, "redirect_uri": REDIRECT,
            "response_type": "code", "scope": SCOPE,
            "access_type": "offline", "prompt": "consent",
        })
        print("Open this URL while signed in as the CHANNEL owner:\n")
        print(f"  https://accounts.google.com/o/oauth2/v2/auth?{q}\n")
        print("After approving, the browser lands on localhost (the page itself")
        print("may not load — that is expected). Copy the WHOLE address bar URL.")
        return 0

    # exchange
    parsed = urllib.parse.urlparse(a.redirect_url)
    code = urllib.parse.parse_qs(parsed.query).get("code", [None])[0]
    if not code:
        print("error: no ?code= in that URL — paste the whole address bar",
              file=sys.stderr)
        return 2
    data = urllib.parse.urlencode({
        "client_id": a.client_id, "client_secret": a.client_secret,
        "code": code, "grant_type": "authorization_code",
        "redirect_uri": REDIRECT,
    }).encode()
    try:
        with urllib.request.urlopen(TOKEN_URL, data=data, timeout=30) as r:
            tok = json.load(r)
    except Exception as e:
        print(f"error: exchange failed: {e}", file=sys.stderr)
        return 1
    refresh = tok.get("refresh_token")
    if not refresh:
        print("error: Google returned no refresh_token — revoke access at "
              "https://myaccount.google.com/permissions and run auth-url again "
              "(prompt=consent is already set, so this is rare)", file=sys.stderr)
        return 1
    print("Minted. Run these three commands in the repo root:\n")
    print(f"  gh secret set YT_CLIENT_ID     --body \"{a.client_id}\"")
    print(f"  gh secret set YT_CLIENT_SECRET --body \"{a.client_secret}\"")
    print(f"  gh secret set YT_REFRESH_TOKEN --body \"{refresh}\"")
    print("\nThen thumbnail rotation is live — thumbab.py rotate exchanges the")
    print("refresh token for a fresh access token on every run.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
