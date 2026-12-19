# Paridhan Boutique Pokhara

Frontend adaptation of the original storefront template. The homepage uses still photos, and all five designs have individual product pages with photos and WhatsApp enquiries. Product data and photo references are in `lib/paridhan-catalog.ts`. The old `/products/product1` URL redirects to the peach bridal ensemble.

The catalogue does not take orders or display unverified prices. The inherited demo checkout remains disabled.

```sh
npm ci
npm run build
npx playwright install chromium
npm test
```
