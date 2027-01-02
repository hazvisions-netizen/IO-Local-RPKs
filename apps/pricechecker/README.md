# PriceChecker

PriceChecker is a voice-first hosted RPK for io-local and Lens. It searches grocery products and community price observations, lets the wearer compare supported offers, and keeps saved products and recent searches on the phone.

## Use

On the glasses, turn the Crown to choose a search mode and press the **VOICE SEARCH** item. Speech starts only after that press. Lens returns speech as text, and may transcribe nearby people while the microphone is open. The current upstream guide says capture ends after a pause, 8 seconds without speech, or 30 seconds; Crown turn or press cancels, and the Voice Search menu item can repeat a search. The app stops listening as soon as a final transcript or error arrives.

Examples:

- “Price check 5000159484695” (after selecting Grocery mode)
- “Find the cheapest Nintendo Switch” (optional retail endpoint)
- “Search second-hand listings for a Dyson V15” (optional retail endpoint)
- “Find this product under 100 pounds”
- “The shop is charging 129 pounds” (uses the last product query)
- “Save this product” or “Show delivery costs” after selecting a product/offer

Use Crown turn to scroll and Crown press to choose. Each results/detail screen has a visible Back item or a documented Crown return action. If speech is disabled, Crown navigation and the phone setup text field remain available.

## Supported data

### Open Food Facts

Used for grocery text and barcode lookups. Read-only requests need no key. Product data is community supplied and may be incomplete or incorrect. The app sends one request for a completed search (never search-as-you-type), uses a short in-session cache, and identifies itself with a custom User-Agent. Open Food Facts documents 10 search requests per minute per IP and asks apps to avoid search-as-you-type. Its database is under ODbL; attribution and share-alike obligations apply when redistributing a derived database. PriceChecker displays source attribution and does not bundle a product database.

### Open Prices

Used for prices linked to an Open Food Facts barcode. Price observations include the recorded price, currency, date, and store/location when supplied. These are community observations, not stock checks or guaranteed current offers. Dates and location are shown; missing delivery and availability stay explicitly unknown. The service is rate-limited and asks clients to identify themselves; the app requests a small result set and caches it for ten minutes while running.

### General retail and second-hand listings

There is no mandatory general-retail provider. A public, keyless retailer API with broad coverage and terms suitable for a cross-retailer consumer app was not verified. Best Buy documents product search and a developer key, but its terms restrict using Best Buy pricing for third-party price review; its licence also requires attribution and permits only temporary caching. Walmart's item-search documentation is for Marketplace partners, uses an onboarded access token, and does not establish general consumer use. Amazon's old PA-API is deprecated in favour of Creators API; access requires an Amazon Associates account and API application. Configure an endpoint you operate or are authorised to use in the Lens form. The endpoint must be HTTPS and return the schema below. Its bearer token is optional, kept in Lens's `secret` setting, and sent only to the enabled configured address. The app does not scrape retail websites.

eBay Browse API is not included: eBay says production use requires eligibility, approvals and contracts, in addition to OAuth and application call limits. Sandbox access does not establish production eligibility. No eBay token is shipped or requested by this release.

## Optional retail endpoint contract

PriceChecker sends a `GET` request to the configured HTTPS address, adding `q`, `mode` (`retail` or `used`), `limit` (12), and optional `country` and `currency` query parameters. If a token is set, it sends `Authorization: Bearer <token>`. The endpoint should return no more than a small page of offers:

```json
{
  "provider": "Example catalogue",
  "timestamp": "2027-01-02T12:00:00Z",
  "offers": [
    {
      "id": "listing-123",
      "title": "Maker Model 2 TB",
      "brand": "Maker",
      "model": "Model",
      "retailer": "Example Shop",
      "price": 99.99,
      "currency": "GBP",
      "deliveryCost": 4.99,
      "condition": "new",
      "availability": "In stock",
      "url": "https://shop.example/item/123",
      "timestamp": "2027-01-02T11:55:00Z",
      "attributes": { "capacity": "2 TB", "colour": "black" },
      "comparable": true
    }
  ]
}
```

`condition` accepts `new`, `used`, `refurbished`, or `auction`. Set `deliveryCost` to `null` when unknown; such an offer is labelled with unknown delivery and sorted after known total costs. Set `comparable: false` when a listing is not the same product/configuration. Keep auction offers clearly marked and separate in your own endpoint if fixed-price offers are also returned. Return only data your source terms permit the endpoint and app to display. Product URLs are retained in offer data, but the current hosted-app API does not document an external-link handoff, so PriceChecker cannot open them on the connected phone.

## Saved products and privacy

Saved products and recent searches are kept locally through `iolocal.storage`; there are no accounts, analytics or background price alerts. The app requests only `iolocal.listen`. It does not request location: country/currency preferences are optional text values, and exact location is unnecessary for current sources. The Lens hosted-app API reviewed for this release does not document a general companion text bridge, so phone text entry is supplied through the Lens app setup field and action. No purchases are initiated.

## Limitations

- Open Food Facts can identify grocery products but does not provide broad current retailer prices.
- Open Prices may have no observation for a product, and even recent observations are not live stock or guaranteed prices.
- The optional retail endpoint is user-configured and is not bundled, hosted, or certified by PriceChecker.
- Product matching is conservative and cannot prove every size, colour, bundle or model detail. Check the full listing before relying on a comparison.
- Currency values are not converted. Deal Check compares offers in the configured currency and excludes other currencies.
- Local tests and the RPK emulator cannot verify Lens permissions, live network behavior, phone setup callbacks or physical-glasses readability. No physical glasses validation is claimed.

## Sources checked on 2 January 2027

- [Open Food Facts API documentation](https://openfoodfacts.github.io/openfoodfacts-server/api/) and [API reuse conditions](https://support.openfoodfacts.org/help/en-gb/12-api-data-reuse/94-are-there-conditions-to-use-the-api)
- [Open Prices API documentation](https://prices.openfoodfacts.org/api/docs) and [data access guidance](https://openfoodfacts.github.io/open-prices/guides/data/)
- [eBay Browse API overview](https://developer.ebay.com/api-docs/buy/browse/basics/overview.html)
- [Best Buy Products API](https://developer.bestbuy.com/apis), [Best Buy API terms](https://developer.bestbuy.com/legal), [Walmart Marketplace item search](https://developer.walmart.com/us-marketplace/reference/getsearchresult), and [Amazon Creators API transition](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/paapiv5-deprecation)
- [io-local hosted-app guide](https://github.com/nelssec/io-local/blob/main/examples/hosted/README.md)

The API checks performed during development returned a product lookup, a grocery search, a barcode's Open Prices product, and dated price observations with the documented location relation. Availability may change; provider errors remain visible in the app.

The current upstream guide documents speech through `iolocal.listen.start()` in a direct Crown `press` handler and says a final transcript arrives on `listen`. Its API section documents the permission, but the build matrix still lists location, heading, speech and motion as **Next build**. This app handles a denied/unavailable switch, but the installed Lens release and microphone path require phone/glasses verification.
