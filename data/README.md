# Maker Map data

`spaces.json` is the whole dataset: a JSON array with one object per space.
Run `npm run validate` after editing. The build fails on invalid data, so a
typo can't reach the live site.

## Rules for an entry

- **Verify it exists and is active** from the space's own website before
  adding it, and set `lastVerified` to the date you checked.
- Use `null` for anything you don't know. Never guess prices, years, or tools.
- Keep `equipment` to the most notable models, a few per category. Link the
  full list in `equipmentUrl`.

## Fields

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | kebab-case, unique, stable (it's used in links) |
| `name` | string | |
| `access` | `free` \| `paid` \| `restricted` | Drives pin color. `free` = open to the public at no cost (library card OK). `paid` = open to anyone for a fee (memberships, day passes, punch cards, hourly rental). `restricted` = a university, company, or community group. |
| `accessSummary` | string | 1–2 sentences on how to get in, with prices if listed |
| `accessUrl` | string \| null | page explaining how to join |
| `affiliation` | string \| null | required when `access` is `restricted` |
| `eligibility` | string \| null | who may use it |
| `venueType` | `makerspace` \| `library` \| `university` \| `corporate` \| `studio` \| `community` | |
| `address`, `city`, `state` | string | |
| `lat`, `lng` | number | decimal degrees |
| `website` | string | |
| `googleMapsUrl` | string \| null | a `https://www.google.com/maps/search/?api=1&query=…` link |
| `founded` | integer \| null | year it opened |
| `foundedNote` | string \| null | source or caveat for `founded` |
| `hours` | string \| null | short free text, shown verbatim |
| `hoursUrl` | string \| null | |
| `openHours` | object \| null | machine-readable hours for the "Open now" filter; `null` when hours vary or are unknown (such spaces are hidden while an hours filter is on). Shape: `{ "timezone": "America/New_York", "weekly": { "mon": [["09:00", "20:30"]], ... }, "note": "What these hours cover" \| null }`. Days are `sun`..`sat`; a missing day is closed. Times are `HH:MM` local; an end time may pass midnight as `"26:00"` (2am next day). |
| `equipmentCategories` | string[] | from the list in `src/types.ts` (`3d-printing`, `laser-cutting`, `vinyl-cutting`, `large-format-printing`, `prototyping`, `woodworking`, `cnc-wood`, `metalworking`, `cnc-metal`, `welding`, `casting`, `textiles`, `sewing`, `embroidery`, `electronics`, `robotics`, `computers`, `photography`, `av-media`, `ceramics`, `printmaking`, `jewelry`, `glass`, `bikes`). CNC is split by shop realm: `cnc-wood` covers CNC routers and CNC wood lathes; `cnc-metal` covers CNC mills, CNC metal lathes, and plasma cutters. A space with both gets both tags. |
| `equipment` | object | specific machines grouped by category: `{ "laser-cutting": ["Epilog Zing 16"], "3d-printing": ["Prusa MK3S"], "other": ["Button press"] }`. Keys must be categories listed in `equipmentCategories` (or `other`). Tapping a category tag in the app shows these models. A category tag with no entry here is fine: the tag then says models are not listed. |
| `equipmentUrl` | string \| null | |
| `description` | string | 2–3 neutral sentences |
| `phone`, `email` | string \| null | |
| `sources` | string[] | URLs used to verify the entry |
| `lastVerified` | string | `YYYY-MM-DD` |

Licensed under the Open Database License (ODbL 1.0); see `LICENSE` in this
directory. Share-alike applies: public adaptations of the dataset must be
offered under the ODbL too.
