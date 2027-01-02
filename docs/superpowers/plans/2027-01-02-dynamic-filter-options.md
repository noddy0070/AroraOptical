# Dynamic Filter Options Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** Listing filters come from real product data, cached in the browser for 1 hour.

**Architecture:** One aggregation endpoint returns cleaned distinct values. A framework-free store caches them in localStorage. `catalogFilters.js` turns them into filter sections and does all matching.

**Tech Stack:** Express, Mongoose, React, node:test.

**Spec:** [design](../specs/2027-01-02-dynamic-filter-options-design.md)

## Global Constraints
- Endpoint `GET /api/product/filter-options`, declared before `/:attributeId`.
- localStorage key `arora_opticals_filter_options`, TTL 1 hour, cache version 1.
- No hardcoded option values, no counts, no commits.

## Review Focus
- Corrupted or blocked localStorage: filters still load.
- Product saved while a fetch is in flight: the old answer is not cached.
- Expired copy and failing server: old options still shown.
- Differently cased or spaced values: one option that matches both.
- A ticked value that vanishes from the data: it stays listed so it can be unticked.

### Task 1: API
**Files:** create `api/utils/filterOptions.js`, `api/utils/filterOptions.test.js`; modify `api/controllers/product.controller.js`, `api/routes/product.route.js`, `api/package.json` (test list).
**Produces:** `buildFilterOptions(facets) -> {gender,brand,shape,frameType,material,color,size}` (string arrays); response `{success, options}`.
- [ ] Failing test, implement, `npm test` passes.

### Task 2: Cache store
**Files:** create `client/src/lib/filterOptionsStore.js`, `filterOptionsStore.test.mjs`, `filterOptions.instance.js`, `client/src/pages/Shop/useFilterOptions.js`; modify `client/package.json`.
**Produces:** `createFilterOptionsStore({fetchOptions, storage, ttl, now}) -> {peek(), load(), invalidate()}`; `useFilterOptions() -> {options, loading, error}`.
- [ ] Failing test, implement, `npm test` passes.

### Task 3: Sections and matching
**Files:** modify `client/src/lib/catalogFilters.js` and its test.
**Produces:** `buildOptionSections(options, selected) -> [{id, options}]`.
- [ ] Failing test, implement, `npm test` passes.

### Task 4: Pages and admin invalidation
**Files:** modify `Filters.jsx` (sections only, `loading` prop), `Shop.jsx`, `ShopAll.jsx`, `SearchResults.jsx`, `AddProduct.jsx`, `EditProduct.jsx`, `Products.jsx`, `BulkUploadProducts.jsx`.
- [ ] Wire up; lint changed files and build.
- [ ] Check in a running browser: one request across `/shop` and `/search`, cache stored, filtering works.
