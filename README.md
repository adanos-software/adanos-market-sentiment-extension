# Adanos Market Sentiment

Adanos Market Sentiment is a Chrome Extension for stock market research. It shows
market sentiment for selected stock tickers from the Adanos Market Sentiment API.

## Features

- Check highlighted stock tickers from the browser context menu.
- Enable page ticker detection from the popup and show a sentiment card after
  clicking a detected symbol.
- Compare up to 10 stock tickers from the popup.
- Show Buzz Score, mentions, bearish and bullish share and the buzz of the last 7 days.
- Choose one of three stock sentiment sources:
  - Reddit
  - X / FinTwit
  - News
- Store the Adanos API key locally in Chrome local storage.
- Minimal API host access: `https://api.adanos.org/*`. Page ticker detection is
  activated with `activeTab` only after explicit user action from the popup.
- Compatible with Adanos Market Sentiment API `1.49.0`, including structured
  compare-limit and historical data-availability messages.

Every charted `trend_history` value represents its own UTC calendar day. The
current partial day's value is not expected to equal the selected-period
`buzz_score`.

## Links

- Adanos: https://adanos.com
- API docs: https://api.adanos.org/docs/
- Privacy policy: https://adanos.com/privacy

## Development

```bash
pnpm install
pnpm verify
```

## Load Locally

1. Run `pnpm build`.
2. Open `chrome://extensions`.
3. Enable developer mode.
4. Click `Load unpacked`.
5. Select the generated `dist/` folder.

## Chrome Web Store Positioning

Single purpose: show stock market sentiment for selected tickers while browsing.

This extension does not collect browsing history, does not inject ads, does not
ship analytics, and does not execute remotely hosted JavaScript. If the user
enables ticker detection on a page, webpage text is scanned locally only to
detect likely stock ticker symbols; page contents are not sent to Adanos.

## Disclaimer

Adanos Market Sentiment provides market sentiment data for research purposes only.
It is not financial advice.
