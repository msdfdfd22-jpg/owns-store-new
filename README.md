# OWNS Orders API (No Discord bot required)

This is a Node.js API for the OWNS static GitHub Pages website and its private web admin dashboard. It uses Discord OAuth2 only to identify customers and the authorized administrator. It does not run a Discord bot, send DMs, or post orders to a Discord channel.

## Deploy

1. Use Node.js 20.11+. Copy `.env.example` to `.env` on your host.
2. Set `DISCORD_CLIENT_SECRET`, your own Discord user ID in `ADMIN_DISCORD_IDS` (pre-filled with the ID you provided), and a random `JWT_SECRET` of 32+ characters.
3. Set `DISCORD_REDIRECT_URI` to `https://YOUR-API-HOST/api/auth/discord/callback`; add that exact URL in Discord Developer Portal OAuth2 Redirects.
4. Set `ADMIN_FRONTEND_URL` to the secret admin page URL shown in the root README.
5. Run `npm install` and `npm start`. Use persistent storage for `data/` and `private-uploads/`.
6. Set `API_BASE_URL` in the website `config.js` to the API HTTPS origin.

## Access and privacy

Admin API endpoints require both a valid Discord OAuth token and a matching Discord user ID in `ADMIN_DISCORD_IDS`. The hidden page URL is not authentication. Receipts are private and served only to an authenticated admin. The admin dashboard response does not include license keys. Only the matching customer can receive their license through `/api/me/orders`. Payment is verified manually before approval.
