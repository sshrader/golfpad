# golfpad

A 3D golf game with random courses and three computer rivals, public at `/`, plus a private Solana coin launcher at `/admin` (copied from `trumppad`).

## Run

    npm install
    npm run build     # bundles the launcher's browser code
    ADMIN_TOKEN=your-long-random-token npm start
    npm test

## Railway

Deploy as a normal service (it needs the Node server, so not a static Website).

- Set `ADMIN_TOKEN` to a long random value. Without it `/admin` is off.
- Add a volume mounted at `/data`, or launch records and coin images are lost on each redeploy.
- Set `PUBLIC_URL` to the site's https address.
- The launcher uses devnet until `CLUSTER=mainnet`.

## Launcher settings

| Name | Meaning |
|---|---|
| `CLUSTER` | `mainnet`, anything else is devnet |
| `RPC_URL`, `DEVNET_RPC_URL` | private RPC endpoints |
| `PLATFORM_ID` | your LaunchLab platform account (create it on `/admin/manage`) |
| `PLATFORM_WALLET` | receives the platform share of pump.fun creator fees; defaults to `C8BdBLW1GdnCR86nSpcfRMbshvHqwKq9qSTTdSn71AeV` |
| `PUMP_PLATFORM_BPS` | that share in basis points, default 100 |
| `FOUNDER_WALLET`, `TOKEN_CA`, `BLOCKED_WORDS` | optional |
| `PINATA_JWT` | optional: stores each new coin's image and JSON on IPFS through Pinata (the key needs file write access) |
| `PINATA_GATEWAY` | optional: your `name.mypinata.cloud` address, used in those links |
| `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`, or `OPENAI_API_KEY` | optional AI ideas |

`/metadata/` and `/images/` are public on purpose: wallets and launchpads read coin details from them.
