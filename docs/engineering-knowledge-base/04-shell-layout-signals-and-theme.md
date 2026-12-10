# Shell layout, responsive UI, Signals and theme management

**Status — implemented.** The shell contains a responsive layout, reactive theme preference and keyboard interactions. Browser coverage for the full accessibility matrix and permission-aware sidebar behavior remains pending.

## Requirements and design

Operators use the shell with different viewports, input devices and color preferences. Navigation needs a persistent desktop sidebar and a dismissible mobile drawer. Keyboard users need sensible initial focus, containment during interaction, Escape dismissal and focus restoration. Theme changes should resolve from light, dark or system, persist when browser storage permits, and avoid a first-paint mismatch.

**High-level design**

```text
Shell Router → ShellLayout → Sidebar, Header, route outlet
Header → ThemeService → HTML theme attribute → CSS custom properties
Header → AuthFacade → read-only authenticated user and session actions
```

**Low-level design**

```text
isSidebarOpen signal → overlay, inert header and active CDK focus trap
BreakpointObserver → desktop transition closes mobile drawer
Theme preference signal + system media signal → computed resolved theme
index.html startup script → matching first-render theme attribute
```

**Drawer sequence**

```text
Operator → Header: press menu button
Header → ShellLayout: emit menuToggle
ShellLayout → Signal: open overlay and trap focus
ShellLayout → Sidebar: focus first link after render if still open
Operator → ShellLayout: Escape, backdrop or link
ShellLayout → Header: restore focus to trigger
```

## Implementation evidence

1. `2ca83e4` introduced shell layout, sidebar, header, theme service and common design tokens.
2. The current checkout wires AuthFacade selectors and login/logout commands into the Header, with generic action errors and clearing of stale user presentation.
3. The checkpoint also covers late render scheduling. A ShellLayout spec closes the drawer before the scheduled focus callback and asserts no stale focus move.

| Path                                                                    | Responsibility                                              |
| ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| `commerceops-shell/src/app/core/layout/shell-layout.ts`                 | Drawer state, breakpoint, focus and Escape behavior         |
| `commerceops-shell/src/app/core/layout/shell-layout.html`               | Layout composition and CDK accessibility bindings           |
| `commerceops-shell/src/app/core/layout/header.ts`                       | Signals for user display, theme control and session actions |
| `commerceops-shell/src/app/core/services/theme.ts`                      | Validated preference storage and resolved theme             |
| `commerceops-shell/src/index.html`, `commerceops-shell/src/styles.scss` | Initial preference read and CSS design tokens               |

Excerpt from the drawer toggle:

```ts
afterNextRender(
  () => {
    if (this.isSidebarOpen()) {
      this.sidebar()?.focusFirstLink();
    }
  },
  { injector: this.injector },
);
```

The desktop breakpoint is `48.0625rem`. The root CSS uses `--co-*` custom properties and a `data-theme` selector. Theme preference is non-sensitive and can persist as `commerceops-theme`; it has no relation to session storage or authorization. A blocked or invalid storage value falls back to system preference.

## Troubleshooting and verification

Exact CI coverage command is `npx nx test commerceops-shell --coverage --runInBand --skip-nx-cache`. The [checkpoint verification](README.md#checkpoint-verification) reports local commands and results. Unit tests cover focus restoration, responsive breakpoint close, selected route ARIA state, theme storage exceptions and header action failure. The render-race test exercises an asynchronous failure mode. Incident logs, original first-paint measurements and an external accessibility report are historical evidence unavailable.

Angular Signals avoid redundant component subscription plumbing for browser state. RxJS remains appropriate for breakpoint events already exposed as streams. Pure CSS can simplify the responsive layout but cannot by itself implement router-driven focus restoration. A shared component kit improves consistency but creates a versioned contract across remotes. Browser persistence costs little and does not require a user-profile API. User-account synchronization would need a server contract, privacy review and conflict policy. Evaluate startup script compatibility with production CSP and validate contrast and focus in actual browsers.

[CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-17](https://kritisuman.atlassian.net/browse/CO-17) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19) · [Initial shell UI](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) · [Auth selectors foundation](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd)

## Foundational and advanced interview questions

1. **Why use a signal for drawer state?** The boolean is synchronous, local and read directly in the template. Angular can track the exact consumers and update bindings without a manually managed subscription.
2. **What does a computed signal add?** It derives a value from other signals and recalculates when its dependencies change. ThemeService uses it to resolve system preference to light or dark.
3. **When should you use an effect?** Use an effect for synchronization with a boundary such as the DOM. Keep derived values in computed selectors so they can be read predictably.
4. **Why does the drawer wait for rendering before focusing?** The focusable link must exist in the correct visible layout. A late callback rechecks that the drawer is still open.
5. **What is focus restoration?** When an overlay closes, the triggering element becomes the predictable place for continued keyboard interaction. Shell restores focus to the menu button.
6. **What differs between viewport styling and accessible interaction?** CSS changes layout. Interaction requires behavior such as focus containment, appropriate names and active-state announcement.
7. **Why use rem units?** They respond to the root font size and can support user scaling. Test both zoom and base font changes to verify the resulting layout.
8. **Why has theme initialization got two paths?** A lightweight script establishes the initial attribute before Angular finishes mounting. ThemeService then owns reactive updates during the session.
9. **Why limit stored preference to a small union?** Storage is outside the type system. Runtime validation prevents unrecognized values becoming unsupported DOM selector state.
10. **Where does remote style inheritance happen?** CSS custom properties inherit through the composed DOM. Shell can expose documented tokens without giving remote features control of the app-wide preference model.

## Principal Engineer scenarios

1. **How do you verify focus ownership when the drawer is toggled rapidly?** Assert the delayed focus callback rechecks open state, that focus remains at the trigger and that there is no stale backdrop or keyboard trap.
2. **How do you diagnose screen-reader disorientation after navigation?** Observe focus and announcements through route changes, then test restoration and the destination's page heading live in multiple supported browsers.
3. **How do you eliminate a dark-mode flash on cold page load?** Measure first paint and align pre-bootstrap preference resolution with ThemeService. Harden script delivery with the chosen CSP mechanism.
4. **How should the shell react to an OS color-mode change while open?** Confirm the media-query change updates only users following system preference. Explicit light/dark selection should remain stable.
5. **How should theme selection behave if private browsing blocks storage?** Catch failures and use in-memory preference for the active document. Maintain a stable default and avoid letting an optional preference block startup.
6. **How do you stop a remote CSS reset from overriding shell colors?** Scope component styles, clarify token ownership and test the remote within the shell. Remove global selectors from feature style bundles.
7. **How do you investigate missing navigation at 200 percent zoom?** Verify breakpoint behavior under zoom, text wrapping and focus order. Validate adaptive layout at the effective viewport instead of relying on physical display sizes.
8. **How do you diagnose rendering jank during theme changes?** Profile CSS recalc and repaint. Use stable global variables, remove expensive effects and batch visibility or transition work only where telemetry shows value.
9. **How do you handle a visible sidebar link after a permission change?** Treat presentation and route authorization as separate contracts. Keep route and API enforcement active, then verify proposed link visibility using the same permission source.
10. **How do you test focus when the viewport crosses the desktop breakpoint?** Test resizing with the drawer open. Decide where focus should land when desktop navigation becomes permanently available and validate with a real browser.

## Challenging follow-ups

1. **Is `aria-modal` sufficient for modal navigation?** It informs assistive technology. Actual focus containment and background interaction need implementation and verification, including meaningful semantic structure.
2. **Can changing one CSS custom property trigger a large repaint?** Yes, inherited values can affect much of the document. Limit layout-affecting token changes and measure actual visual cost.
3. **Would SSR alter the startup design?** Yes. The server lacks browser storage and matchMedia. Design a stable initial preference strategy and verify hydration consistency.
4. **Do frontend accessibility tests cover platform AT combinations?** DOM assertions capture useful contracts but cannot establish screen-reader and browser behavior. Test the supported combinations with manual and browser evidence.
5. **Should the Header read user data directly from the provider SDK?** Keep it on read-only facade selectors to preserve provider independence and ensure logout/session replacement updates the same UI state.
