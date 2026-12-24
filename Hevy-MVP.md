# Hevy hackathon implementation plan

## The question to answer

“I’m at the hotel gym. Which parts of my usual Hevy routine can I do here, and what can I swap?”

Build a mobile web companion that compares one routine against two gym inventories, explains missing equipment and lets the lifter approve substitutions in a local copy. The demo succeeds when someone can switch gyms, identify the blockers and produce a usable plan in under a minute without editing the original routine.

**Planning assumptions** — Two builders, one weekend, 12 focused hours each, one demo account, no existing codebase. Estimates below are person-hours. This is a prototype. The report estimates 8–14 engineer-months for its broader production MVP (p. 10).

## Scope decisions

| Priority | Deliverable | Effort | Why it earns time |
| --- | --- | ---: | --- |
| P0 | Test read access, define routine format and provide synthetic data | 3 h | Establish an honest Hevy demo path immediately |
| P0 | Manual branch picker, two inventories and editable equipment checklist | 3 h | Works without location permissions or a venue provider |
| P0 | Exercise requirements, compatibility results and missing items | 4 h | Makes the difference between gyms visible |
| P0 | Curated swaps, approval, undo and copyable plan | 4 h | Gives the lifter an actionable result |
| P0 | Phone layout, integration tests, reset and rehearsal | 4 h | Protect the demo even when the network fails |
| P1 | Finish live read-only routine import if the access test passes | 3 h | Demonstrates the actual integration |
| P1 | Remember preferred branch per routine and compare both counts at once | 1 h | Helps a repeat visitor decide where to train |
| Reserve | Fix failures, capture a short backup walkthrough | 2 h | Keep this time free |

If working solo for 12 hours, use the six-exercise fixture below, static inventories, one swap per blocker and a plain text summary. Skip P1, inventory editing and persistent state. Preserve the switch, explanations, undo and rehearsal.

## Integration boundary

The report (pp. 3–6, 11) distinguishes completed workouts and routine data from Hevy’s internal gym and wearable features. [Hevy’s API guide](https://help.hevyapp.com/hc/en-us/articles/44834585028375-How-to-Access-and-Use-the-Hevy-API) confirms exercise metadata and routine access and excludes live wearable sync. The connected Hevy tools expose routine reads and exercise search, but those tools do not supply credentials to a standalone app.

1. In the first hour, check the [developer portal](https://developers.hevy.com/) with the demo owner. For a private local demo use an existing authorized personal key if available. Keep it in a server-only, ignored environment file. Never expose an owner-key endpoint publicly. Use synthetic data on any public preview.
2. Read one routine and resolve its exercise templates. Inspect actual IDs, pagination, set targets, rest, grouping, equipment and custom exercise handling. Record a field mapping without logging private payloads. Confirm the routine can be matched by ID. Do not rely on names alone.
3. If access or schema validation fails within 60 minutes, switch to the synthetic provider. Mark the UI “Sample routine” or “Imported from Hevy” according to the actual source. Never silently replace a failed import. Offer a visible sample button and retry.
4. Keep Hevy read-only throughout. No writes, background sync, gym tags or implied native check-in. A selected gym describes where the user plans to train. It proves nothing about a past workout.

## Build the vertical slice

Use one TypeScript app with React and Next.js route handlers. Run locally with a narrow phone viewport. Keep inventories and rules in versioned JSON. Store only inventory overrides and optional preferences locally. Keep imported routine contents and draft changes in memory. A reset action clears companion state.

| Component | Contract |
| --- | --- |
| Routine provider | List routine IDs and titles, then load a selected routine through a server handler or fixture adapter. Return source, routine ID, title and ordered exercise rows. |
| Exercise row | Stable row ID, template ID, display title, set targets, rest seconds and optional superset group. Distinguish repeated exercises by row ID. |
| Gym | Local branch ID, display name, equipment IDs, inventory source and last reviewed date. A checklist toggle changes only that branch. |
| Rule | Template ID, required equipment IDs and ordered alternative template IDs. Use explicit fixture IDs for synthetic data and verified IDs for live imports. |
| Draft | Routine ID, gym ID and accepted replacement per row. Derive the display from the immutable original. Isolate drafts by routine and gym. |

**Screen 1 — Choose.** Show source, routine selector and two branch cards. Display how many original exercises are ready at each branch. Allow an equipment checklist correction. Describe inventory as equipment present, with no claim about current occupancy.

**Screen 2 — Review.** Keep the original order. Show Ready, Missing or Needs review on every row, with missing items named. Show the highest-ranked eligible swap and a reason. Offer Accept and Undo. If no swap fits, leave the row unresolved.

**Screen 3 — Take the plan.** Show original → replacement, retained targets and remaining issues. Copy plain text with a selectable fallback. Keep sets, reps, rest and grouping where representable. Clear the original load on replacement and flag incompatible target types for review. Never describe a partial plan as ready.

### Matching rules

1. Normalize equipment aliases once. Use explicit IDs such as flat_bench, barbell, rack, plates and dumbbells. A broad machine label cannot establish which machine is present.
2. For each known rule compute missing = required minus present. An explicitly empty requirement is ready. An absent rule or incomplete inventory yields Needs review for uncertain rows. Always include unknown rows in the denominator.
3. For blocked rows inspect a short human-reviewed list of similar movements. Offer only candidates with verified rules and zero missing items. Never auto-apply a swap. Do not infer equivalence from muscle group alone.
4. Recompute after every switch, toggle or undo. Invalidate any accepted swap that loses required equipment. Show original coverage separately from draft coverage.

### Demo fixture and expected results

Downtown has a rack, barbell, plates, flat bench, dumbbells and a lat pulldown station. Hotel has dumbbells and a flat bench. These are fictional branches.

| Original | Required equipment | Hotel result |
| --- | --- | --- |
| Barbell bench press | Rack, barbell, plates, flat bench | Offer dumbbell bench press |
| Barbell back squat | Rack, barbell, plates | Offer dumbbell goblet squat |
| Lat pulldown | Lat pulldown station | Unresolved, no reviewed alternative |
| Dumbbell curl | Dumbbells | Ready |
| Dumbbell Romanian deadlift | Dumbbells | Ready |
| Floor plank | None | Ready |

Downtown starts at **6/6**. Hotel starts at **3/6** and reaches **5/6** after both approvals. Add the pulldown station in the checklist to demonstrate a user correction and reach **6/6**. Removing the bench must invalidate the dumbbell press. Reset restores the seed data.

## Weekend execution

| Focused hours | Builder A — integration and rules | Builder B — product and UI | Exit check |
| --- | --- | --- | --- |
| 0–2 | Time-box credentials, agree data contract, build fixture adapter | Sketch phone flow, seed branches and checklist | Both render the same six rows |
| 2–5 | Implement pure matcher, alternatives and fixture tests | Build branch switch and missing-item rows | 6/6 changes to 3/6 with correct reasons |
| 5–8 | Implement draft state, invalidation and target handling | Wire approval, undo, summary and copy | Hotel reaches 5/6 and unresolved row stays visible |
| 8–10 | Finish live adapter if viable, otherwise expand failure tests | Add preferred gym if stable, check phone layout and reset | Both data paths clearly labeled |
| 10–12 | Run regression tests and simulate API failure | Rehearse, capture backup walkthrough, polish biggest friction | Two clean runs from reset |

At hour 8 freeze scope if the fixture flow fails. Use all remaining time for P0. If live integration works early, prioritize a routine with verified mappings over expanding the catalog.

## Acceptance and demo

- Unit tests cover multiple required items, empty versus unknown rules, repeated rows, unavailable alternatives, branch isolation and stale replacements.
- Integration tests simulate an empty routine list, expired credentials, rate limiting and offline mode. Stop repeated requests, display the failure and let the presenter select sample mode. Confirm no upstream write requests.
- At 360 px width, verify no horizontal scrolling, readable status text without color and keyboard-accessible controls. Check copied text against the screen and compare the source routine before and after editing.
- Give three testers the hotel task without explaining controls. Target at least two finishing within 60 seconds and all three identifying the unresolved exercise. Record time and the first point of confusion. These are proposed targets.

**90-second pitch** — Spend 15 seconds showing the original routine and source. Switch to Hotel and name the three blockers in 20 seconds. Accept both swaps in 20 seconds. Explain the unresolved pulldown, correct the inventory and copy the result in 25 seconds. Close with 10 seconds showing the unchanged original.

## After the hackathon

1. **Private pilot.** Validate multi-user OAuth, current review requirements and scopes before onboarding. Add server-side token protection, per-user storage, disconnect cleanup and a small verified inventory directory. Measure how often users correct inventories or reject swaps.
2. **Personal gym history.** Import completed workouts on demand. Let users explicitly assign, change or remove a branch. Keep unassigned workouts separate. Count distinct workouts by branch first. Add exercise-specific records only after normalizing units and defining eligible sets. Test moving a workout between gyms without double counting.
3. **Reliable sync.** Follow the report’s pp. 4 and 8 design after validating the current API. Verify webhook signatures, upsert by account and workout ID, reconcile edits and deletions with a saved event cursor, and test duplicate delivery. Keep gym assignments separate from imported data.
4. **Faster selection.** Pilot a QR link to a known branch with confirmation and manual fallback. Consider optional foreground proximity only if selection is a measured bottleneck. Defer background geofencing and watch apps.
5. **Partnership track.** Ask Hevy about native gym IDs, gym-tag writes and inventory linkage. Leave live wearable state, member discovery and leaderboards outside the roadmap until access and sharing permissions are established.

Primary input — *Deep Research Report: Hevy Compatibility, Gym-Aware Features, and Implementation Feasibility*, especially pp. 5–11. The schedule, fixture, prioritization and success targets are proposed hackathon decisions.
