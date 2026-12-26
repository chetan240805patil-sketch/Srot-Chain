# Mobile/Desktop Parity Audit

Audit date: 2026-10-28. Scope: static review of `frontend/src`, `frontend/index.html`, role pages, flows, navigation, and responsive CSS. No feature-code changes were made.

| Feature | Works on desktop | Works on mobile | Difference found | Fix |
|---|---|---|---|---|
| Login | Yes | Yes, with stacked auth card | Likely usable at 360px, but inputs may be below 16px and must be verified | Enforce >=16px input font and keep Verify/theme controls visible |
| Registration | Yes | Partially audited | Role grid and card adapt; no platform-specific branches found | Re-test every role registration and mobile overflow |
| Verify Batch entry from login | Yes | Yes | Verify button exists and navigation is shared; mobile header/spacing needs verification | Keep shared button at >=44px and verify all themes |
| Verify Batch page | Yes | Partially audited | Back, language and theme are shared; public lookup and scanner remain in one component | Add/verify sticky or top Back affordance, 44px targets, scanner/manual fallback |
| Verify by deep link/refresh | Yes | Expected yes | Browser hash handling appears platform-neutral; origin fallback logic is state-based | Add device tests for refresh and direct hashes |
| Browser Back from Verify | Yes by intended logic | Intended yes | Uses history when origin was pushed and state fallback otherwise; hash listener contains desktop-neutral code | Automate/re-test origin stacking and fallback; keep replacement history for in-page lookup |
| Farmer dashboard/navigation | Yes | Yes via sidebar/menu | Mobile sidebar is available behind menu; every NAV destination is shared | Verify no 360px header overflow and that menu has focus/Esc behavior |
| Distributor dashboard/navigation | Yes | Yes via sidebar/menu | Shared sidebar destinations | Verify menu width, touch targets and close affordance |
| Transporter dashboard/navigation | Yes | Yes via sidebar/menu plus transporter action bar | Shared navigation remains; action bar is layout-only | Confirm action bar never replaces or hides navigation functionality |
| Factory dashboard/navigation | Yes | Yes via sidebar/menu | Shared sidebar destinations | Verify menu width and touch targets |
| Admin dashboard/navigation | Yes | Yes via sidebar/menu | Shared sidebar destinations | Verify menu and every governance destination |
| Theme toggle | Yes | Added on shared header and login/Verify | Theme state is shared; mobile topbar hides some controls at <=420px via icon sizing rules | Verify theme toggle, language and notifications remain >=44px/visible |
| Language switcher | Yes | Yes | Mobile-specific CSS reduces button min-width/font below comfortable targets, violating parity touch guidance | Restore 44px touch width where practical; never hide a language |
| Search | Yes | No equivalent displayed on topbar <=720px/960px | `.search { display:none }` at mobile widths; search functionality disappears rather than wrapping | Add a mobile search affordance or keep search visible in layout |
| Notifications/profile | Desktop/large mobile yes | Profile metadata and some controls are hidden | Profile meta is intentionally secondary, but notification/profile controls may become 40px at <=420px | Preserve same actions, add >=44px targets, mobile menu equivalent for profile |
| Chain status/block number | Yes | Hidden under <=960px/720px | Display:none hides status context | Keep status in an overflow/header detail menu or responsive row, not removed |
| Tables | Desktop table | Mobile stacked cards; every field mapped through data-label | Card layout preserves cells, but action columns and long values need re-test; some cards may hide print-only/UI media content | Keep every visible field/action and add horizontal fallback if content overflows |
| Loading state | Expected shared | Shared markup/CSS | No platform-specific branch found | Verify skeleton/min-height and focus during async actions |
| Empty state | Shared pages | Shared pages/cards | No platform-specific branch found | Verify mobile cards and CTA wrapping |
| Error state/retry | Shared pages | Shared pages/cards | No platform-specific branch found | Verify retry is >=44px and aria-live content is readable |
| Modals | Desktop centered | Mobile bottom-sheet CSS in some styles | `batch-modal` is bottom-aligned <=720px; generic dialogs and detail drawer need viewport testing | Use max-height 100dvh/safe-area insets, trap focus, add visible close/tap target on every modal |
| Detail drawer | Desktop right drawer/mobile right drawer | Fixed full/viewport width behavior | Uses `100vh`, may be obscured or clipped by mobile browser chrome; drawer close is absolute | Replace 100vh with 100dvh and add safe-area bottom/44px close |
| Toasts | Yes | CSS likely fixed/toast root | Overflow, long text, close/timeout behavior not confirmed | Test long localised text and 360px width; preserve aria-live and safe inset |
| Farmer Flow A receipt confirmation | Desktop yes | Yes if same buttons/cards are accessible | Fields/status/actions may be in stacked table cards; no platform logic found | Re-test entered quantity, mismatch dispute, and confirmation at 360px |
| Distributor create/assign/dispatch input Flow A | Desktop yes | Shared forms/actions | Layout adapts; dispatch immutability must not differ | Verify create, assign and dispatch forms, validation and locked fields on mobile |
| Transporter pickup/delivery/checkpoint | Desktop yes | Shared action bar + scanner + forms | Mobile action bar should not hide equivalent page actions | Verify pickup/delivery GPS/checkpoint actions on 360px and 768px |
| Transporter manual location entry | Desktop QR/GPS component likely shared | Needs parity audit | GPS error handling may offer coordinates/geolocation but fallback naming must be identical across platforms | Inspect/manual-test same geolocation denial fallback on both; add manual lat/lng where missing |
| QR scanner/manual batch fallback | Shared html5-qrcode component | Shared component | Secure-context and camera-denied messages are code-based identically, but manual fallback always rendered; verify mobile scanner container/height and HTTPS | Keep same code path; add clear retry/stop and >=44px controls; test denied/no-camera/non-secure |
| GPS ping logging | Shared component/API action | Shared | No user agent/screen branch found; browser permission UX differs by browser but app logic should remain identical | Verify denial message, manual coordinates fallback, queued state offline |
| Leaflet maps | Dynamic import shared | Shared dynamic map | Avoid fixed viewport issues; map resize/orientation needs explicit resize handling | Add ResizeObserver/window resize invalidateSize and theme-neutral tiles |
| Chart.js dashboards | Dynamic import shared | Shared dynamic chart | Chart resize may depend on containers; theme change event must rebuild/update | Add ResizeObserver/orientation handling and theme-aware data/colors |
| Flow B farmer create produce/QR | Desktop yes | Shared form/card | QR creation component is shared | Verify declared quantity, grade, QR and immutability at 360px |
| Flow B transporter pickup/transit/delivery | Desktop yes | Shared checkpoint form | Shared API actions | Test every checkpoint and off-chain evidence entry mobile |
| Flow B factory receive/grade/pending payment | Desktop yes | Shared receipt/payment forms | Layout may require stacking and bottom sheets | Verify >5% threshold, automatic dispute, pending payment and paid action |
| Flow B 7.5% shortfall dispute/admin resolution/payment block | Desktop API logic | Shared API logic | No platform-specific logic found | Re-test at both widths and themes; payment action remains hidden until resolution |
| Flow C farmer/factory raise dispute | Shared action pages | Shared action pages | Mobile overflow and button wrapping possible | Verify side-by-side view, causes, evidence, hashes and back navigation at 360px |
| Admin dispute side-by-side/on-chain/off-chain resolution | Desktop yes | Shared view | No edit/delete controls expected; mobile side-by-side CSS may collapse/wrap | Preserve both sides and blockchain hashes; resolution notes clearly off-chain only |
| Admin registrations | Desktop yes | Shared table/cards and forms | Approval/reject controls must remain accessible | Verify 44px controls and reject reason is visible mobile |
| Admin read-only all-batches/activity/analytics | Desktop yes | Shared cards/charts/tables | No edit/delete controls found in audit targets | Verify no ledger mutation controls; all data remains visible via cards on mobile |
| Immutability after dispatch | API/state rules shared | Same API/state | No platform branches found | Add UI audit to ensure no edit/delete button is revealed by card/row layout |
| Public unauthenticated Verify page | Yes | Shared public renderer | Shared header may show authenticated-only controls? In Verify renderer verify user theme/language only | Audit no private batch role controls on public render |
| Browser and keyboard interactions | Desktop click/focus | Tap and focus need parity | No mouse-only listeners found in initial grep; visible CSS `:hover` may not affect action availability | Verify all hover-only tooltip/menu state has tap/keyboard equivalent |
| Modals/dropdowns close methods | Desktop Escape/click | Mobile touch close | Drawer/batch modal close buttons and backdrop are shared; focus trap implementation must be audited globally | Verify Escape, backdrop tap, close button and focus restoration |
| Viewport units | Desktop browser | Mobile browser toolbar | Multiple `100vh` rules in shell, sidebar, auth, drawers and modals | Replace app/full-screen/modal heights with `100dvh` (fallback `100vh` where needed) |
| Viewport meta | 360/desktop neutral | `viewport-fit=cover` present | Meta lacks exact request canonical string only in width ratio representation: currently width=device-width, initial-scale=1.0, not comma-free issue | Normalize to `width=device-width, initial-scale=1, viewport-fit=cover` |
| iOS input font | Desktop doesn't zoom | Potential iOS zoom | No global input >=16px audit confirmed | Set form inputs, selects and textareas to font-size >=16px |
| Safe-area bottom navigation | Desktop not applicable | Not clearly implemented | Mobile action bar and modals do not show `env(safe-area-inset-bottom)` rules in audited CSS | Add safe-area padding to bottom bar/modals/toasts and content |
| Reduced motion | Desktop may animate | Mobile may animate | No `prefers-reduced-motion` audit rule found | Add reduced-motion overrides for transitions/animations/spinner/scroll behavior |
| Touch target 44px | Desktop buttons may be >=44 by default | Some CSS explicitly <=40 at <=420px and language buttons 22-24px | Violates minimum; icons and compact controls need fixes | Set all interactive controls to min-height/min-width 44px on mobile without hiding actions |
| Horizontal overflow | Desktop normal | Several mobile rules stack or grid | 360px test needed for topbar, auth card, verify controls, batch steps, scanner and modals | Add bounded grid/flex; prevent fixed width/long hash overflow |
| Orientation resize | Desktop/window resize | Mobile orientation change | Leaflet/map/chart may not receive resize; CSS no JS orientation branch | Add resize handling through ResizeObserver/window resize invalidate/resize, without changing data |
| Print actions/media CSS | Desktop print-only maybe | Mobile CSS can conflict with print | Existing `display:none !important` print rules do not indicate hidden app actions for users | Ensure parity CSS blocks only print, not mobile interaction |
| Platform-specific feature branches | No `innerWidth/userAgent/touchstart` logic found | QR/GPS relies secure context/capability, not platform detection | Capability checks are required and shared, but secure-context fallback must be identical | Continue capability checks for camera/GPS context, never add screen/platform enable/disable branches |
| Data access | Every page should use api.js | Shared same code | Static audit did not find direct mock DB imports in pages; verify all page modules remain so | Keep all mutations/reads through `src/services/api.js` |
| Formatting en-IN/INR/ISO | Desktop shared utils | Shared utils | Formatting is not platform-dependent in code | Verify every date/currency path at 360px with real en-IN locale |
| Escape user-provided text | Desktop uses esc() in templates | Shared templates | Need audit all new dynamic HTML and scanner values for esc() | Continue using esc(); add lint/manual scans before parity sign-off |

## Initial Findings Summary

Confirmed parity blockers found during audit:

1. Mobile CSS hides the global search, chain status and profile metadata; this is a feature/status difference, not layout-only.
2. Topbar and language controls include widths/sizes under 44px at <=420px.
3. `100vh` appears in app shell, sidebar, auth, drawers and modal sizing and should use `100dvh` with fallbacks.
4. The viewport meta has `initial-scale=1.0`; normalize it exactly to the requested form.
5. Mobile table stacking is implemented, but it must be re-tested for every field/action at 360px and 768px.
6. Mobile action bar and bottom sheets need safe-area insets and complete close/focus behavior.
7. QR/GPS/Leaflet/Chart.js components are platform-neutral at the code level; real-device capability behavior remains to be tested.

## Final Status

STEP 1 audit complete. Implementation is not started. Awaiting approval before STEP 2.
