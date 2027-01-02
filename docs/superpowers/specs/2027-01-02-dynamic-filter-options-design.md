# Dynamic filter options: design (approved 2027-01-02)

**Intent.** Filters on `/shop`, `/search` and the category pages list only values that products really have, so new stock never needs a code change.

**Goals.** One endpoint (`GET /api/product/filter-options`) returns every option list. The browser saves it in localStorage (`arora_opticals_filter_options`) for **1 hour**. One matching rule on every listing page.

**Non-goals.** Per-value counts. New database indexes (237 products). The Accessories demo page and contact-lens filters. Merging differently spelled brands.

**Approaches.**
- Consolidated endpoint plus 1-hour browser cache. **Chosen.**
- The same plus a version check on every visit: instant for everyone, one extra request per visit. Rejected.
- Build options from the loaded products (what `/shop` does today): no cache or invalidation, but does not meet the caching requirement.

**Decisions.**
- Values are trimmed, and case or spacing variants merged. Matching ignores case and spacing.
- Colours keep the existing family grouping. Sizes come from the "Exact Size" attribute.
- A filter with no values is hidden (Frame Type today).
- A failed or malformed response never replaces a saved copy. An expired copy is still used while a refresh fails.
- Saving, deleting or importing a product in the admin panel clears the copy in that browser. Others catch up within 1 hour.
- Price and category filters on `/shop` stay as they are.

**Left to the builder.** File layout and loading indicator.
