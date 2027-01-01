# Broker dashboard

A dashboard for a Saxo Bank account and a DEGIRO account, each with a gauge that shows how close the account is to a margin call.

- **Saxo**: balance, margin, positions, open orders, accounts and P/L, and a page that places a ladder of limit orders. A small Hono server logs in to the Saxo OpenAPI with OAuth PKCE and refreshes the login in the background, so you only log in again when Saxo ends the session.
- **DEGIRO**: DEGIRO has no API, so the server reads the `Account.csv` statement you upload, with [libdegiro](https://github.com/nyg/libdegiro), and prices the positions with justETF. It never logs in to DEGIRO.

## Saxo margin gauge

The gauge shows Saxo's "margin and loan utilisation" (`MarginAndCollateralUtilizationPct`, or the higher of margin and collateral utilisation when Saxo does not return it).

With a single account in the client's currency, the margin comes from that account's balance, where Saxo applies the margin lending collateral rates, as SaxoTraderGO does. Otherwise it comes from the client balance, which counts less collateral for an account with margin lending. Saxo has not confirmed which of the two decides a margin call.

| Utilisation | Shown as | Meaning |
|---|---|---|
| below 50% | Safe | |
| 50% to 75% | Watch | |
| 75% to 100% | Margin call | Saxo Switzerland sends margin calls from 75% |
| 100% or more | Close-out | Saxo may close positions and cancel open orders |

The levels come from [Saxo's Lombard loan page](https://www.home.saxo/en-ch/accounts/lombard-loan). Other Saxo entities may use other levels.

## DEGIRO margin gauge

DEGIRO makes a margin call when either of two tests fails, and the gauge shows the share of the loan each allows, whichever is higher. The loan is the negative cash balance in the statement.

- **Credit test**: the loan against the collateral value, the share of each position's value DEGIRO lends against.
- **Margin test**: the loan against the value of the positions less DEGIRO's portfolio risk. DEGIRO computes the risk from product categories, sectors and currencies the statement does not carry, so paste the "Value of portfolio" and "Portfolio Risk" amounts from DEGIRO's Available to trade in the Margin settings card, which saves the risk as a percentage of the value. Without it, the gauge shows the credit test alone.

The collateral value uses each position's credit percentage, which depends on the account profile you choose in the Margin settings card:

| Profile | Credit |
|---|---|
| Custody | 0% |
| Basic | 70% |
| Active | 33% |
| Trader | 70% |
| Custom | the percentage you enter |

The percentages are DEGIRO Switzerland's, from its [margin loans page](https://www.degiro.ch/en/investing/margin-loans); choose Custom where your DEGIRO entity differs. A position can override its profile's percentage in the Positions table, for example 0% for a product DEGIRO does not lend against. A position without a credit percentage or a price counts for no collateral, so the estimate errs high. The Account card lists the same figures as DEGIRO's Available to trade, to compare them.

| Loan to collateral | Shown as | Meaning |
|---|---|---|
| below 50% | Safe | |
| 50% to 75% | Watch | |
| 75% to 100% | Near a call | |
| 100% or more | Margin call | Free space is negative: DEGIRO asks you to add money or sell, and may sell positions itself |

The cash comes from the statement, so upload a newer one after you trade, deposit or withdraw. Update the portfolio risk when DEGIRO's changes noticeably, as it does when the portfolio's composition changes.

Prices come from [justETF](https://www.justetf.com) in the account currency: an exchange quote, or the fund's last published NAV where justETF has none. They are kept for 5 minutes. Cash in other currencies is converted with the ECB rates from [Frankfurter](https://frankfurter.dev).

## Ladder orders

The Ladder orders tab spreads limit orders evenly between a low and a high price and splits a total value or number of units equally between them. The low and high can also be levels of an underlying, such as Bitcoin for a Bitcoin ETN: each limit price is then the level times the instrument's current price divided by the underlying's.

Prices are rounded to the instrument's tick size, down for buys and up for sells. The preview refuses orders that would fill immediately unless you allow them. Placing takes three steps: preview, a Saxo precheck of every order, and typing `place N` to confirm. Orders go out one per second, and placing stops at the first one Saxo refuses.

The server sends no precheck and no order unless `ORDERS_ENABLED=true`.

## Saxo app

Create a live app on the [Saxo developer portal](https://www.developer.saxo/openapi/appmanagement) with the PKCE grant type. Register one redirect URL per address you open the dashboard on, without a port, for example `http://localhost/callback` and `http://192.168.1.10/callback`.

Saxo accepts any port at login time only on `localhost`. Any other address must match exactly, so the server sends Saxo its callback URL without a port, and it must also be reachable on port 80. See [Port 80](#port-80).

## Development

```bash
cp .env.example .env
```

Set `SAXO_APP_KEY` in `.env`, then:

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173 and log in to Saxo, or upload a DEGIRO `Account.csv` in the DEGIRO tab.

## Running it on a server

The server runs the TypeScript sources directly, so it needs Node.js 24 or later and pnpm. It serves the built page from `dist/`.

```bash
git clone https://github.com/nyg/broker-dashboard.git ~/.local/opt/broker-dashboard
cd ~/.local/opt/broker-dashboard
mkdir -p -m 700 "${XDG_CONFIG_HOME:-$HOME/.config}/broker-dashboard"
cp .env.example "${XDG_CONFIG_HOME:-$HOME/.config}/broker-dashboard/env"
chmod 600 "${XDG_CONFIG_HOME:-$HOME/.config}/broker-dashboard/env"
```

In that `env` file, set `SAXO_APP_KEY`, `HOST=0.0.0.0` and the addresses you open the dashboard on in `ALLOWED_HOSTS`. Then, from a login shell, so that Node.js and pnpm are on the `PATH`:

```bash
make install-service
```

This installs the dependencies, builds the page, and installs and starts a systemd user service. The dashboard then starts at boot, without a login (the target enables lingering for your user), and restarts if it crashes. The service gets the `PATH` and XDG directories of the shell that ran `make install-service`, since the systemd user manager sets neither. It can write only to its folders in `$XDG_STATE_HOME` and `$XDG_DATA_HOME`, so keep `TOKEN_FILE` and `DEGIRO_FOLDER` at their defaults.

`make status`, `make logs`, `make restart` and `make stop` manage it, and `make uninstall-service` removes it. To update, `git pull`, then `make install-service` again. Do the same after changing the Node.js version, since the service runs the `node` that was on the `PATH`.

Earlier versions kept the Saxo login and the DEGIRO files in `~/.broker-dashboard`. Move them to their new folders, and remove `TOKEN_FILE` and `DEGIRO_FOLDER` from the `env` file if they point there:

```bash
mkdir -p -m 700 "${XDG_STATE_HOME:-$HOME/.local/state}/broker-dashboard" "${XDG_DATA_HOME:-$HOME/.local/share}/broker-dashboard"
mv ~/.broker-dashboard/saxo-tokens.json "${XDG_STATE_HOME:-$HOME/.local/state}/broker-dashboard/"
mv ~/.broker-dashboard/degiro "${XDG_DATA_HOME:-$HOME/.local/share}/broker-dashboard/"
```

### Port 80

The login callback arrives on port 80. A user service cannot listen on it, so forward port 80 to the server's port with nftables, for example in `/etc/nftables.conf`:

```
table ip broker_dashboard
flush table ip broker_dashboard

table ip broker_dashboard {
	chain prerouting {
		type nat hook prerouting priority dstnat; policy accept;
		tcp dport 80 redirect to :8766
	}
}
```

Then run `sudo nft -f /etc/nftables.conf`.

## Configuration

| Variable | Default | |
|---|---|---|
| `SAXO_APP_KEY` | | App key of the Saxo app |
| `SAXO_AUTH_ENDPOINT` | `https://live.logonvalidation.net/authorize` | |
| `SAXO_TOKEN_ENDPOINT` | `https://live.logonvalidation.net/token` | |
| `SAXO_API_URL` | `https://gateway.saxobank.com/openapi` | `https://gateway.saxobank.com/sim/openapi` for the simulation environment |
| `HOST` | `127.0.0.1` | Address the server listens on |
| `PORT` | `8766` | |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Host names the server answers to, which blocks DNS rebinding |
| `TOKEN_FILE` | `$XDG_STATE_HOME/broker-dashboard/saxo-tokens.json` | Saved Saxo login, readable only by its owner |
| `ORDERS_ENABLED` | `false` | `true` lets the Ladder orders tab precheck and place orders |
| `DEGIRO_FOLDER` | `$XDG_DATA_HOME/broker-dashboard/degiro` | Uploaded DEGIRO statement and credit settings, readable only by their owner |

## Security

The saved login gives full access to the Saxo account for as long as it keeps being refreshed, including trading if the app allows it. With `ORDERS_ENABLED=true`, anyone who can open the page can place orders. Keep the server on a private network that only your devices reach.

The DEGIRO statement lists every movement of the account. The server sends justETF only the ISINs of the positions, and Frankfurter only currency codes.
