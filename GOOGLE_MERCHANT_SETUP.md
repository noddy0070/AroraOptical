# Google Merchant Center sync

Sends products from MongoDB to Merchant Center (account 5841078079) using Merchant API v1.

## One-time setup

1. **Give the service account access.** Merchant Center → Settings → People and access → Add person:
   `arora-merchant-api@ao-merchant-center.iam.gserviceaccount.com`, access level **Admin**.
2. **Enable the API.** Google Cloud console → project `ao-merchant-center` → APIs & Services → enable **Merchant API**.
3. **Register the project** (once), from `api/`: `node script/registerMerchantDeveloper.js`.
   `GOOGLE_MERCHANT_DEVELOPER_EMAIL` must be a Google account. Wait a few minutes afterwards.
4. **In Merchant Center**, complete business information, verify and claim `www.aroraopticals.com`,
   and set up shipping and return policies that match the site. The sync does not send shipping.
5. Check: `npm run merchant:check`

`api/script/` is git-ignored, so the registration script exists only on the machine that has it.

## Test with one product first

Run from `api/`:

```bash
npm run merchant:sync -- --dry-run                              # validate everything, send nothing
npm run merchant:sync -- --product 6addffa8f97675abe934a998     # send one product
npm run merchant:sync -- --status 6addffa8f97675abe934a998      # approval status (after a few minutes)
```

The first send creates an API data source named "Arora Optical API feed".
Then confirm the product under Products in Merchant Center. To test an update, change its price in
the admin panel and run the `--product` command again: it should report `updated`, not a second item.

After that: `npm run merchant:sync -- --limit 10`, then `--all`.

## Settings (`api/.env`)

Required: `GOOGLE_MERCHANT_ACCOUNT_ID`, `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` (relative to `api/`),
`GOOGLE_MERCHANT_DEVELOPER_EMAIL` (registration only), `STORE_BASE_URL`, `PRODUCT_PATH_TEMPLATE`, `MONGO`.

Optional:

| Variable | Default | Meaning |
|---|---|---|
| `MERCHANT_AUTO_SYNC` | `false` | `true` sends changes as products are added, edited, deleted or sold |
| `MERCHANT_UNTRACKED_STOCK_AVAILABILITY` | `IN_STOCK` | For products with no size/stock data |
| `MERCHANT_CONTENT_LANGUAGE` | `en` | |
| `MERCHANT_FEED_LABEL` | `IN` | |
| `MERCHANT_CURRENCY` | `INR` | |
| `MERCHANT_DATA_SOURCE_ID` | found or created | Use an existing API data source |

## Vercel

In the API project → Settings → Environment Variables, add:

- `GOOGLE_SERVICE_ACCOUNT_KEY_JSON`: paste the whole key file, from `{` to `}`. It is used instead of
  `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` when both are set.
- `GOOGLE_MERCHANT_ACCOUNT_ID`, `STORE_BASE_URL`, `PRODUCT_PATH_TEMPLATE`, and any optional settings
  above that you use locally.

Redeploy afterwards. Then check `GET /api/merchant/connection` while logged in as an admin.

## Keeping listings current

Google expires API products after 30 days. Run `npm run merchant:sync -- --all` daily (cron or Task
Scheduler). It sends only new, changed, or 25-day-old products and removes listings for deleted ones.

## Endpoints

All need the admin login cookie.

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| GET | `/api/merchant/connection` | super-admin, admin | Check credentials, access, registration |
| POST | `/api/merchant/products/sync` | all admin roles | Add or update one product |
| PUT | `/api/merchant/products/:id/sync` | all admin roles | Force resend |
| DELETE | `/api/merchant/products/:id` | all admin roles | Remove from Google and keep it out of bulk runs |
| POST | `/api/merchant/products/sync-all` | super-admin, admin | Bulk sync |
| GET | `/api/merchant/products/status?status=Failed&page=1&limit=50` | all admin roles | Sync tracking |
| GET | `/api/merchant/products/:id/google-status` | all admin roles | Approval and issues |

For large catalogues prefer the command line over `sync-all`: a serverless request can time out.

### Examples (illustrative, not captured from a live run)

```http
POST /api/merchant/products/sync
{ "productId": "6addffa8f97675abe934a998" }

200 { "success": true, "result": { "productId": "6addffa8f97675abe934a998", "action": "created",
      "merchantProductName": "accounts/5841078079/productInputs/en~IN~6addffa8f97675abe934a998",
      "warnings": ["No GTIN or MPN: Google may limit this listing"] } }
```

```http
POST /api/merchant/products/sync-all
{ "limit": 10 }            // or { "all": true }, optionally "dryRun": true or "force": true

200 { "success": true, "dryRun": false, "processed": 10, "succeeded": 9, "failed": 1,
      "skipped": 0, "aborted": null, "results": [ ... ] }
```

```http
422 { "success": false, "code": "INVALID_PRODUCT", "message": "No valid https image URL." }
502 { "success": false, "code": "PERMISSION_DENIED", "message": "Service account has no permission: ..." }
```

## Behaviour and limitations

- `Synced` means Google accepted the submission, **not** that the product is approved. Check `google-status`.
- `isSellable: "false"` or deletion removes the listing. Out of stock only changes availability.
- Price sent is `price`, the amount shown on the product page. The `discount` field is not sent.
- One listing per product. Products with several sizes are not split into size variants.
- No barcode fields exist. Add general attributes named `GTIN` or `MPN` to send them.
- A product that becomes invalid after being listed keeps its old listing until fixed or removed.
- The key file is git-ignored, so a Git-based Vercel deployment will not have it. On Vercel, set
  `GOOGLE_SERVICE_ACCOUNT_KEY_JSON` to the file's full contents instead (see below).
- On serverless hosting, background auto-sync may be cut off. The daily run picks up what was missed.
