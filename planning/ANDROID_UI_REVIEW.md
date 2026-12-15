# Android UI review: delivery-mobile vs web app

Reviewer: Mira Calder (UI). Date: 15 Dec 2026. Scope: `delivery-mobile` (Expo SDK 58, RN 0.88) compared with the web app `delivery-app/src` (styles.css + screens).
Context: one-handed use in a van, day and night, often with gloves. The founder wants the same UI as the web app.

## Verdict

**Visual parity is very high, about 95%.** `src/theme.ts` is a faithful port of the `styles.css` tokens: same day and night hex values, same type scale (56/32/24/20/20/16, ×1.2 for "Extra large"), same spacing (16 pad, 16 card radius, 14 button radius, 56 tap, 72 tab bar), and the same copy on nearly every screen. Touch targets are generous: almost everything is 56dp or more, primary actions are 64–72dp, and checkboxes are 72dp.

**The gaps are Android behaviour, not visual design:** hardware back throws away Import work, the bottom sheet can sit under the 3-button navigation bar, the keyboard covers the Import paste box and its buttons, system font scaling is unbounded (fixed heights clip), and there is no press feedback (ripple) on most tappable surfaces. A few web-parity drifts (Import source order and copy, Copy/Call button widths, Stats reason label width) are cheap to fix.

---

## 1. Per-screen findings

Legend: ✅ OK · ⚠️ fix · ❌ broken / risky

### Global shell (`App.tsx`, `src/components/ui.tsx`, `src/theme.ts`)

| Area | Finding |
|---|---|
| Colors | ✅ Identical to web tokens. `*Bg` tints are precomputed correctly. |
| Type scale | ✅ Identical. Roboto (system) = web `system-ui` on Android. |
| Spacing / radii | ✅ Identical. |
| Status bar | ✅ `expo-status-bar` follows the in-app theme, and the root pads `insets.top`. A transparent bar over `bg` is correct for edge-to-edge (do **not** copy the web's blue `theme-color`). |
| Nav bar | ⚠️ Edge-to-edge is enforced on SDK 58. The tab bar pads `insets.bottom` ✅, but nav-bar icon colour follows the *system* theme, not the in-app theme. With in-app Night on a light-mode phone (3-button nav), the icons can become dark-on-dark. |
| Window background | ⚠️ `userInterfaceStyle: automatic` means the root window is white when the system is light. With in-app Night forced, you get a white flash on launch and during keyboard and Modal animations. |
| Bottom sheet (`Sheet`) | ❌ The Modal is `navigationBarTranslucent`, but the content bottom padding is a fixed `PAD + 24` (40dp). On 3-button nav (48dp) the last option ("Other…" reason / "Waze") sits partly **under the nav buttons**. A gloved tap can hit Home instead. This is the core "Not done" flow. |
| Snackbar | ✅ Position, 64dp height and 56×88dp UNDO all match the web. ⚠️ The literal `UNDO` string can be read letter-by-letter by TalkBack, so add `accessibilityLabel="Undo"`. |
| Press feedback | ⚠️ Only `Btn` (scale 0.98) and `SourceTile` (opacity) react to touch. `Card`, then-row, stop rows, tab items, checkboxes, `IconBtn`, segmented and radio cards give **no** feedback. With gloves, the driver can't tell whether a tap registered. Android norm: ripple. |
| Non-text contrast | ⚠️ `border` #b8c0cc on #ffffff = **1.8:1**, and night #2e3845 on #0b0f14 = **1.6:1**. That is fine for decorative card edges but fails WCAG 1.4.11 (3:1) for **interactive boundaries**: text inputs, secondary buttons, stepper buttons, the segmented track, unselected radio cards. In sunlight, inputs look borderless. (The web has the same issue.) |
| Text contrast | ✅ All text pairs pass AA. Day: text2/bg 9.3:1, primary/bg 6.8:1, white/success 5.4:1, white/danger 6.0:1, warning/warningBg 4.9:1. Night: text2/bg 9.1:1, primary/bg 7.3:1, dark-on-primary 7.3:1. |
| Large font scaling | ❌ `allowFontScaling` is on (good) but uncapped. System 200% × in-app XL 1.2 × body 20 gives 48dp body and **134dp display**. Fixed `height`s clip: `Badge` (44), tab bar (72), chart labels (20). Display text breaks mid-number on Progress. |
| Back behaviour | ✅ Order is sheet, then overlay stack, then tab → Today, then exit. ❌ The Import wizard isn't step-aware (see Import). |

### Tab bar (`App.tsx` lines ~202–233)

- ✅ Parity: 72dp + inset, 28dp icons, 16/600 labels, text2 inactive, primary active, quarter-width indicator.
- ⚠️ Indicator is 3dp with radius 2. The web uses **4dp** with radius `0 0 4 4`.
- ⚠️ `height` is fixed, so at 1.5× font scale "Settings" (16 × 1.2 × 1.5 = 29dp) plus a 28dp icon overflows. Use `minHeight`.
- ⚠️ No ripple. ✅ Targets are about 90×72dp per tab on a 360dp phone.
- P2 idea: tapping the already-active tab scrolls that screen to the top (Android convention).

### Today (`src/screens/Today.tsx`)

- ✅ Copy, order and sizes match the web exactly: Navigate is xl 72dp; Delivered and Not done are lg 64dp; actions sit on the thumb side and swap for left-handed users.
- ⚠️ **Address tap target:** the `Pressable` around the h1 address is only as tall as the text (one line = 38dp < 48dp).
- ⚠️ **ProgressCard a11y:** `accessibilityLabel="Open progress"` replaces the content, so TalkBack never says "12 of 40 parcels" (same on the web).
- ⚠️ A long note or 3-line address pushes Delivered below the fold on a 360×640dp phone. Parity keeps the layout as-is for now (see P2 sticky action bar).
- ⚠️ Chip box icon is 18dp; the web uses 20dp.
- ✅ Empty, finished and all-handled states match the web.

### Stops (`src/screens/Stops.tsx`)

- ✅ Sticky header (mini progress 56dp + segmented), 88dp rows, 72dp checkbox, 56dp chevron, 56dp parcel rows, left-handed mirroring. All match the web.
- ❌ **Segmented truncation on 360dp phones:** each half is about 134dp of text width, so "Remaining (12)" at 20/600 (~150dp) shows as "Remaining (1…", and the count gets cut off.
- ⚠️ **Gloves:** the chevron (expand) and the checkbox (mark delivered) touch each other with 0dp gap. A fat-finger tap marks the stop delivered (undo exists, but it costs a step).
- ⚠️ Row body has no label. TalkBack reads "3, 14 Baker St, 2 parcels, dot, 1.2 km". Use `stopAriaLabel`.
- ⚠️ `ScrollView` + `map` over 100+ stops will jank on budget phones. Use `FlatList` (no visual change).

### Stop detail (`src/screens/StopDetail.tsx`)

- ✅ Copy, status pill, NOTE / PARCELS cards, Navigate xl, action row and disabled Delivered all match the web.
- ⚠️ **Parity:** the web's `.btn-row > .btn { flex: 1 }` makes Copy address and Call share the row equally. On mobile they are content-width and wrap unevenly.
- ⚠️ The top bar title is a generic "Stop" (same on the web). P2: "Stop 7" helps orientation.
- ✅ Top bar 64dp, Back 56dp, content clears the nav bar via `insets.bottom`.

### Import (`src/screens/Import.tsx`)

- ❌ **Android back loses work.** Hardware back, edge swipe and the top-bar Back all pop the whole Import overlay from any step: photos, review (with edited addresses), start. Edge-swipe back is easy to trigger by accident with gloves. Needs step-aware back plus a discard confirmation.
- ❌ **Keyboard overlap (paste).** With edge-to-edge, `adjustResize` no longer shrinks the view, and there's no keyboard-avoiding wrapper. On 360×640dp with a ~300dp keyboard, the textarea (top at ~330dp) is half-covered and **Read list is hidden**. The same happens on Review (lower address inputs) and Start (`autoFocus` start address hides **Start route**).
- ⚠️ **Parity, source order and copy.** Web: `Take photo` (Printed list or handwritten note) → `Photo or screenshot` (From your gallery, several pages at once) → `File` → Paste → `Type manually`. Mobile: `File` first, then a combined `Photo or screenshot` (Camera or gallery…), and no `Take photo` tile.
- ✅ "Paste from clipboard" is a good native addition: no typing needed with gloves. Keep it.
- ⚠️ Photos step: the web shows a vertical list (72×96 thumbnail + label row). Mobile shows an 88×116 grid. The web also styles "Choose from gallery" as ghost; mobile uses secondary.
- ⚠️ The geocoding `Switch` on the Start step stands alone (native ~48dp target) instead of using the `ToggleRow` pattern (72dp, whole row tappable).
- ⚠️ Error `Alert`s use `accessibilityRole="alert"`, which TalkBack does not announce on its own.
- ✅ Stepper 56dp, trash 56dp (far from +), radio cards 72dp, Cancel on reading/working steps.
- Note: the web Review step has "View photos". Mobile doesn't (feature gap, not layout; track separately).

### Progress (`src/screens/Progress.tsx`)

- ✅ Display number, tiles, lists, Finish route xl, and copy all match the web.
- ❌ **Finish route has no confirmation** when stops are still open. The warning caption sits *below* a 72dp button at the end of a long scroll, and there's no undo. One gloved mis-tap ends the route. (Same on the web; fix both.)
- ⚠️ Display text (56dp, weight 800) at 1.3× system scale breaks "120 / 140" across lines.

### Stats (`src/screens/Stats.tsx`)

- ✅ Tiles, chart, best day, reasons and copy match the web.
- ❌ **Period segmented truncates** on 360dp: about 78dp per label, so "This week" and "This month" become "This w…" and "This m…".
- ⚠️ Reason label width is a fixed `150`. The web uses `9em`, i.e. 180dp at body 20, and it scales with XL.
- ⚠️ Chart value and axis labels are hard-coded at 12dp (same as the web) and are unreadable in a moving van. They also ignore the XL setting.

### Settings (`src/screens/Settings.tsx`)

- ✅ Order, segmented choices, toggles, Data section and native `Alert.alert` confirms are all correct for Android. The test-version chip copy correctly differs from the web ("data stays on this phone only").
- ⚠️ **Parity:** the web has a `Handwriting reading` segmented control (`Auto (cloud when available)` / `On this phone only`). Mobile shows a `Cloud reading` toggle only when cloud is configured. Use the web label and control.
- ⚠️ `Choice` label has `marginBottom: 8` on top of `gap: 8`, so 16dp. The web legend gap is 8dp.

---

## 2. Prioritized fix list

All values are in dp unless noted. "Also web" means apply the same change to `delivery-app` to keep the two in sync (founder sign-off).

### P0: ship blockers (core flow, data loss, hidden controls)

1. **Bottom sheet clears the nav bar.** File: `src/components/ui.tsx` → `Sheet`.
   Use `const insets = useSafeAreaInsets();` and set the ScrollView `contentContainerStyle.paddingBottom: PAD + 8 + insets.bottom` (16 + 8 + inset). Keep `maxHeight: '90%'`. Test on 3-button nav plus the "Why not done?" sheet with all reasons.

2. **Step-aware Android back in Import.** Files: `src/ui.tsx`, `App.tsx`, `src/screens/Import.tsx`.
   - Add `setBackInterceptor(fn: (() => boolean) | null)` to `Ui`. In `Shell`, keep it in a ref. In both `hardwareBackPress` and the top-bar `IconBtn` Back, call `interceptor.current?.()` first and only `pop()` if it returns `false`. (Don't rely on a second `BackHandler` listener in `Import`: Shell re-registers after child effects, so its listener runs first.)
   - Import's interceptor: `photos → source`, `review → source` (confirm if edited), `start → review`, `reading → cancelReading()`, `working → abort` (keep the list order, same as Skip), `source → false` (let Shell pop).
   - Confirm when leaving Review/Start with ≥1 non-empty draft: `Alert.alert('Discard this list?', '{n} stops will be lost.', [{text:'Keep editing', style:'cancel'}, {text:'Discard', style:'destructive'}])`.
   - Keep `predictiveBackGestureEnabled: false` until this is tested.

3. **Keyboard avoidance on Import.** File: `src/screens/Import.tsx` (all steps with a `TextInput`).
   Add `react-native-keyboard-controller` (`KeyboardProvider` in `App.tsx`) and swap those `ScrollView`s for `KeyboardAwareScrollView` with `bottomOffset={16}` and `keyboardShouldPersistTaps="handled"`.
   Paste card: textarea `minHeight: 160, maxHeight: 240` (scrolls inside). When the textarea is focused, **Read list** must stay visible above the keyboard.
   Inputs: Review address `returnKeyType="next"` focusing the next stop; Start address `returnKeyType="go"` + `onSubmitEditing={start}`.

4. **Cap font scaling and replace fixed heights.** Files: `src/theme.ts`, `src/components/ui.tsx`, `App.tsx`, `src/screens/Stats.tsx`.
   - Export `MAX_SCALE = { body: 1.5, heading: 1.3, display: 1.2, chrome: 1.2 }` and pass `maxFontSizeMultiplier`:
     - `T` / body / label / caption / input: **1.5**
     - h1 / h2 / badge: **1.3**
     - `s.display`: **1.2**
     - tab labels, top bar title, snackbar, chip: **1.2**
     - `TextInput`: **1.5**
   - `s.badge`: `height: 44` → `minHeight: 44` (small: `minHeight: 32`).
   - Tab bar container: `height` → `minHeight: TABBAR_H + insets.bottom`.
   - Stats chart axis label: `height: 20` → `minHeight: 20`.
   - Test at Android Settings → Display → Font size max + in-app "Extra large".

5. **Segmented labels must not truncate.** Files: `src/components/ui.tsx` → `Segmented`, `src/theme.ts` → `segBtn`.
   `segBtn.paddingHorizontal: 12 → 8`. Label `numberOfLines={2}`, `textAlign: 'center'`. `minHeight` stays 48 and grows with two lines. Do **not** shrink the font. Verify on a 360dp-wide emulator: Stops "Remaining (12)" / "Done (3)" and Stats "Today / This week / This month" must show in full.

### P1: next build (gloves, contrast, safety, parity)

6. **Ripple on every tappable surface.** File: `src/theme.ts` + every `Pressable`.
   New tokens: `ripple` day `rgba(11,15,20,0.12)`, night `rgba(242,245,248,0.16)`. Add `android_ripple={{ color: c.ripple, borderless: false }}` to `Card`, then-row, `StopRow` body, `StopCheckbox`, `ParcelCheckbox`, tab items, `Segmented`, `RadioCard`, `SourceTile`, `StepperBtn`, `IconBtn` (use `borderless: true, radius: 28`), and `Btn` (keep the scale). Use `foreground: true` when there's a filled background so the ripple isn't hidden.

7. **Strong border for interactive boundaries (WCAG 1.4.11).** File: `src/theme.ts` (also web: `--border-strong`).
   New token `borderStrong`: day **#6b7684** (4.6:1 on #ffffff, 4.1:1 on #f1f3f6), night **#6b7788** (4.2:1 on #0b0f14, 3.8:1 on #161c24).
   Apply to `s.input.borderColor`, `Btn` secondary border, `StepperBtn` border, `s.segmented.borderColor`, unselected `RadioCard` border, and `SourceTile` border. Keep `border` for cards, dividers and the tab-bar top edge.

8. **Confirm Finish route when stops are open.** File: `src/screens/Progress.tsx` (also web).
   If `!p.allHandled`: `Alert.alert('Finish route?', '{n} stops are still open. They will count as not done.', [{text:'Keep going', style:'cancel'}, {text:'Finish route', style:'destructive', onPress: actions.finishRoute}])`. Move the caption **above** the button.

9. **Separate expand from mark-delivered.** File: `src/screens/Stops.tsx` → `StopRow`.
   Add an 8dp spacer between the chevron `Pressable` and the checkbox (`marginRight: 8` on the chevron; `marginLeft: 8` when left-handed). Optional: a 1dp `c.border` vertical divider, 40dp tall, centred.

10. **Theme-matched system bars and window.** File: `App.tsx`.
    Add `expo-navigation-bar` and `expo-system-ui`. On theme change: set nav-bar button style to light icons in night and dark icons in day, then call `SystemUI.setBackgroundColorAsync(c.bg)`. Verify on 3-button nav with system Light + in-app Night.

11. **Import parity: source tiles.** File: `src/screens/Import.tsx` (source step). Match the web order and copy exactly:
    1. `Take photo`, hint "Printed list or handwritten note", `IconCamera`. Calls `takePhoto()` directly, then goes to the photos step.
    2. `Photo or screenshot`, hint "From your gallery, several pages at once", `IconImage`. Calls `chooseFromGallery()`, then the photos step.
    3. `File`, hint "PDF, Word, Excel, CSV or TXT".
    4. Paste card (keep "Paste from clipboard").
    5. `Type manually`.
    When OCR is unavailable, tiles 1–2 stay dashed with the hint "Needs the full app build (coming soon)".

12. **Today address and progress card a11y and target.** File: `src/screens/Today.tsx`.
    - Address `Pressable`: `minHeight: 48, justifyContent: 'center'`, `accessibilityHint="Opens stop details"`.
    - `ProgressCard` label: `` `${p.parcelsDelivered} of ${p.parcelsTotal} parcels delivered, ${p.stopsDelivered} of ${p.stopsTotal} stops. Open progress` ``.
    - Chip `IconBox` size 18 → 20 (in `Chip`, change the `Icon size={18}` to 20).

13. **Haptic confirmation** (native-only, no visual change). File: `src/screens/Today.tsx`, `StopDetail.tsx`, `Stops.tsx` → `useToggleStop`.
    `expo-haptics`: `notificationAsync(Success)` on Delivered, `impactAsync(Light)` on parcel tick, `notificationAsync(Warning)` on fail reason. This confirms the tap through gloves without looking.

### P2: polish and parity drift

14. **Copy/Call equal width.** `StopDetail.tsx`: give both `Btn`s `style={{ flex: 1 }}` and the row `flexWrap: 'nowrap'`. If Call is absent, Copy stays full width.
15. **Stats reasons label.** `Stats.tsx`: `width: 150` → `width: fs.body * 9` (180 at Large, 216 at XL), matching the web `9em`.
16. **Chart labels readable.** `Stats.tsx`: `small.fontSize 12 → 14` and `× scale` (use `fs.caption * 0.875`). Also web `.chart__val/.chart__label 12px → 14px`.
17. **Tab indicator parity.** `App.tsx`: indicator `height: 3 → 4`, `borderRadius: 2` → `borderBottomLeftRadius: 4, borderBottomRightRadius: 4`.
18. **Settings parity.** Replace the `Cloud reading` toggle with `Choice` label "Handwriting reading", options `Auto (cloud when available)` / `On this phone only` (show it only when OCR is available). Remove `marginBottom: 8` from the `Choice` label.
19. **Geocoding switch.** `Import.tsx` Start step: swap `Card + Switch` for `<Card style={{gap:0, paddingVertical:0}}><ToggleRow …/></Card>`.
20. **Announce errors.** `Alert` (danger): add `accessibilityLiveRegion="assertive"`. Snackbar UNDO: `accessibilityLabel="Undo"`.
21. **Stop row label.** `StopRow` body `Pressable`: `accessibilityLabel={stopAriaLabel(stop)}`, `accessibilityHint="Opens stop details"`. Mark the "·" separator `importantForAccessibility="no"`.
22. **Photos step parity.** Vertical list rows: 72×96 thumbnail, radius 8, label "Page n" flex 1, Remove `IconBtn` on the right. "Choose from gallery" → `variant="ghost"`.
23. **Lists.** `Stops` / `StopList`: `FlatList` with `keyExtractor`, same row component. No visual change.
24. **Top bar title.** "Stop" → "Stop {order}" (also web).
25. **Later, propose to the founder (also web):** a sticky bottom action bar on Today (Navigate 72 + Delivered/Not done 64, `bg` with a 1dp top border, padded by `insets.bottom`). It keeps primary actions in the thumb zone regardless of address or note length. Not for this release: it changes the web layout.

---

## 3. App icon and splash direction

**Concept: "a pin with a tick".** A map-pin silhouette with a bold check mark cut out of its head. It says "stop delivered" at a glance, reads at 24dp, and matches the existing stroke icon style (rounded caps, heavy stroke). No wordmark in the icon.

**Colors** (from existing tokens; no new brand):
- Brand blue `#0052CC` (day primary / web theme-color)
- White `#FFFFFF`
- Night bg `#0B0F14`, night primary `#5AA2FF`

### Adaptive icon (Android 8+)
| Layer | Spec |
|---|---|
| Canvas | 108×108dp. Export **1024×1024 px** PNG (Expo resizes). |
| Safe zone | Keep the glyph inside the central **66dp circle** (≈ 626 px of 1024). Aim for the glyph bounding box ≈ 56dp tall (≈ 530 px) for breathing room under all masks. |
| Foreground | `android-icon-foreground.png`: white `#FFFFFF` pin + transparent tick cut-out, transparent background, no shadow. |
| Background | Solid `#0052CC`. Use `"backgroundColor": "#0052CC"` only and **delete `backgroundImage`** from `app.json` (both are set today, which is redundant). |
| Monochrome (Android 13 themed icons) | `android-icon-monochrome.png`: same silhouette, single-colour (white) on transparent, 1024 px, same safe zone. Android tints it. |
| Legacy / store | `icon.png` 1024×1024 full-bleed blue square with white glyph. Play Store listing icon **512×512** PNG, no rounded corners (Play applies the mask). |

### Splash (Android 12+ SplashScreen API via `expo-splash-screen`)
- Icon area 288×288dp with content inside the **192dp circle**. Export `splash-icon.png` at 1024×1024 with the glyph within the central ~66%.
- **Day:** background `#FFFFFF`, pin `#0052CC`. This blends straight into the white Today screen with no blue-to-white flash.
- **Night:** background `#0B0F14`, pin `#5AA2FF` (`splash-icon-dark.png`). No bright flash in a dark cab.
- Config:

```json
["expo-splash-screen", {
  "image": "./assets/splash-icon.png",
  "imageWidth": 192,
  "backgroundColor": "#FFFFFF",
  "dark": { "image": "./assets/splash-icon-dark.png", "backgroundColor": "#0B0F14" }
}]
```

- Hold the splash until `hydrate()` resolves (`SplashScreen.preventAutoHideAsync()` at module load, `hideAsync()` when `ready`). This replaces the current blank screen + spinner.

---

## Hand off to developer (Lukas)

- Start with P0 1–5. All of it is layout and behaviour in `ui.tsx`, `App.tsx` and `Import.tsx`; no visual redesign.
- Test matrix: 360×640dp emulator + one real phone; 3-button **and** gesture nav; system Light with in-app Night; font size max with in-app Extra large; TalkBack on Today → Delivered → Undo.
- New tokens (`borderStrong`, `ripple`) go in `PALETTE` day and night. I'll raise the matching web change (`--border-strong`) with the founder so the two stay identical.
- New deps: `react-native-keyboard-controller`, `expo-navigation-bar`, `expo-system-ui`, `expo-haptics` (all Expo-compatible; needs a dev build, not Expo Go, for some).
- Send me screenshots of Today, Stops (360dp), Import paste with the keyboard open, and the "Why not done?" sheet on 3-button nav, and I'll sign off.
