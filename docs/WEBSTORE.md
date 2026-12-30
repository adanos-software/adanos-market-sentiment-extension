# Chrome Web Store Submission Notes

## Listing

Name: Adanos Market Sentiment

Short description:

> Instant stock market sentiment from Reddit, X, and News for selected tickers.

Single purpose:

> Show stock market sentiment for selected tickers while browsing.

## Long Description Draft

Adanos Market Sentiment helps investors, analysts, and market researchers check
stock sentiment directly from Chrome.

Highlight a ticker such as `NVDA`, `TSLA`, or `$AAPL`, right-click, and choose
`Check Adanos sentiment`. You can also enable ticker detection on the current
page from the extension popup; detected stock tickers show a sentiment card
after click. You can open the extension popup and compare a
watchlist of up to 10 stock tickers.

Supported sentiment sources:

- Reddit
- X / FinTwit
- News

The extension shows the Buzz Score, mentions, bearish and bullish share, trend and
the buzz of the last 7 days from the Adanos Market Sentiment API.

Your Adanos API key is stored locally in Chrome local storage and is only sent to
`https://api.adanos.org` when you request a sentiment lookup.

Learn more: https://adanos.com

API docs: https://api.adanos.org/docs/

Disclaimer: This extension provides market sentiment data for research purposes
only. It is not financial advice.

## Store URLs

- Developer website: https://adanos.com
- Privacy policy: https://adanos.com/privacy
- Support URL: https://adanos.com/contact

## Screenshot Assets

`pnpm build && pnpm store:images` draws the icons and all store pictures. The popup and
the overlay in them are the built extension with the values of `store/demo/values.json`
(adanos.com, 7 days to 2026-12-30).

- Screenshots, 1280x800: `store/images/01-crowd.png` to `store/images/05-privacy.png`
- Small promo tile, 440x280: `store/images/tile-small.png`
- Marquee promo tile, 1400x560: `store/images/tile-marquee.png`

## Permissions Justification

- `storage`: saves the API key, source preference, analysis period, and watchlist.
- `contextMenus`: adds the right-click ticker lookup action for selected text.
- `activeTab`: allows ticker detection to run on the current tab only after the
  user explicitly clicks "Enable ticker detection on this page" in the popup.
- `scripting`: injects the packaged content script and stylesheet into the
  current active tab after that explicit user action.
- `https://api.adanos.org/*`: calls the Adanos Market Sentiment API.

## Review Guardrails

- No prediction-market or gambling source, link, or mention in the package, the
  listing, or the screenshots. Chrome Web Store rejected 1.0.4 for the Polymarket
  source (violation "Grey Copper", 2026-12-30).
- Manifest V3 only.
- No remote JavaScript.
- No analytics.
- No browsing-history permission.
- No broad API host permission beyond `https://api.adanos.org/*`.
- No broad webpage host permission; page detection uses `activeTab` after
  explicit user action.
- No ad injection.
- No page-content collection; ticker detection runs locally and only clicked
  ticker symbols are sent to the API.
