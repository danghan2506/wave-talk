# WaveTalk Design System: Acoustic Workstation
*Version 2.0 — Architectural Specification & Single Source of Truth*

---

## 1. Brand Strategy & Identity DNA

### 1.1 The Departure from Discord
WaveTalk is **not** a gaming community clone. It ceases all mimicry of Discord's 2015-era gaming lobby paradigm:
* **Discarded Clichés:** The 72px left-hand circular server avatar rail, the 240px rigid channel category tree with `#` hashtag prefixes, Discord's signature `#5865F2` blurple and flat gray surfaces (`#1E1F22`, `#2B2D31`, `#313338`), circular green speaking halos, and toy-like floating input bubbles are **permanently deprecated**.
* **The New Archetype:** **Acoustic Workstation / Linear-tier Communication Hub**. Designed for high-agency teams, engineers, creators, and modern collectives who demand telemetry-level clarity, keyboard-driven velocity, and studio-grade audio visualization.

### 1.2 Core Metaphor: Frequency & Telemetry
The name **Wave** represents:
1. **Acoustic Telemetry:** Real-time soundwave amplitude, tactile frequencies, and studio mixing decks.
2. **Fluid Signal:** Zero-friction asynchronous streams and synchronous low-latency WebRTC pipelines.
3. **Spatial Resonance:** Dynamic presence without visual noise — calm, dark, machined, and intentional.

### 1.3 Logo & Mark Construction: The "Resonance Monogram"
* **Construction Logic:** The WaveTalk mark fuses the geometric letter **`W`** with a 3-bar variable frequency soundwave.
* **Geometry:** Three precision vertical strakes with 45° chamfered terminals, constructed on an 8px isometric grid. The central strake pulses higher than the flanking nodes, embodying an active audio signal.
* **Negative Space:** Crisp 2px optical hair gaps separating the soundbars, remaining razor-sharp at 16×16px favicon scale and authoritative on 4K displays.
* **Wordmark:** Rendered in **`Geist` SemiBold**, track-tight (`letter-spacing: -0.04em`), lowercase lowercase with capitalized initials: **`WaveTalk`** with a micro-dot indicator in Electric Teal.

---

## 2. Visual Theme & Atmosphere

### 2.1 Atmosphere Matrix
* **Density:** `Cockpit Balanced (6.5 / 10)` — High information efficiency without claustrophobia. Spacing communicates hierarchy; borders are micro-fine hairlines rather than heavy dividers.
* **Variance:** `Asymmetric Workstation (7.5 / 10)` — Replaces rigid symmetrical cards with deliberate visual weight balance (e.g., lean navigation dock paired with an expansive communication canvas and floating audio telemetry).
* **Motion:** `Fluid Mass & Spring Physics (7.0 / 10)` — Mechanical, tactile, and weighted. Zero linear or generic ease-in-out transitions.

### 2.2 Materiality & Texture
* **Deep Titanium Canvas:** Surfaces do not look like web browser containers. They feel like anodized dark aluminum and machined glass panels.
* **Subtle Film Grain Overlay:** A systemic fixed pseudo-element (`opacity-[0.025]`, `pointer-events-none`) imparts physical depth, eradicating flat digital sterility.
* **Doppelrand (Double-Bezel Architecture):** Every major interactive window, audio stage, and stream container utilizes nested concentric geometry (machined outer chassis + recessed inner core).

---

## 3. Color Calibration & Palette Roles

The palette is strictly anchored in high-contrast neutral obsidian with a single, controlled accent. Saturation of the accent color is calibrated strictly below 80% to avoid cheap neon saturation.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        WAVETALK COLOR MATRIX                           │
├───────────────────────┬──────────────┬─────────────────────────────────┤
│ TOKEN NAME            │ HEX / VALUE  │ FUNCTIONAL ROLE                 │
├───────────────────────┼──────────────┼─────────────────────────────────┤
│ Canvas Obsidian       │ #090B0E      │ Primary background; deep OLED   │
│ Chassis Outer         │ #0F1217      │ Outer shell for double-bezels   │
│ Surface Core          │ #151921      │ Card, stream & modal surfaces   │
│ Elevated Core         │ #1C222C      │ Hover states, active items      │
│ Hairline Subtle       │ rgba(255,255,255,0.06) │ Structural 1px division       │
│ Hairline Highlight    │ rgba(255,255,255,0.12) │ Inset edge reflection         │
├───────────────────────┼──────────────┼─────────────────────────────────┤
│ Electric Teal (Accent)│ #0EA5E9      │ Single accent: active wave, CTA │
│ Teal Subdued          │ rgba(14,165,233,0.15)  │ Glow ambient, badge fill      │
│ Signal Green          │ #10B981      │ Live audio/video ping indicator │
│ Amber Warning         │ #F59E0B      │ Network latency alert           │
│ Crimson Terminate     │ #F43F5E      │ Disconnect, delete, kick actions│
├───────────────────────┼──────────────┼─────────────────────────────────┤
│ Text High-Contrast    │ #F8FAFC      │ Primary headlines, message body │
│ Text Medium-Contrast  │ #94A3B8      │ Metadata, labels, channel names │
│ Text Low-Contrast     │ #475569      │ Timestamps, inactive shortcuts  │
└───────────────────────┴──────────────┴─────────────────────────────────┘
```

> [!IMPORTANT]
> **Strict Color Bans:**
> 1. Pure Black (`#000000`) is strictly banned — use Canvas Obsidian (`#090B0E`).
> 2. Discord Blurple (`#5865F2`), Discord Grays (`#1E1F22`, `#2B2D31`, `#313338`) are permanently banned.
> 3. AI Neon Purple/Cyan glows with heavy bloom are banned. Shadows are tinted to background hues (`rgba(9, 11, 14, 0.7)`).

---

## 4. Typographic Architecture

WaveTalk relies on weight, proportion, and tracking rather than oversized shouting font scales.

* **Primary Display & Sans Font:** **`Geist Sans`** (Fallbacks: `Satoshi`, `Plus Jakarta Sans`). `Inter` is **banned**.
* **Telemetry & Monospace Font:** **`Geist Mono`** (Fallbacks: `JetBrains Mono`). Used systematically for timestamps, channel telemetry, keyboard shortcuts, bitrate tags, and code blocks.

### Typography Hierarchy Table
```
┌────────────────────┬───────────┬─────────┬──────────────┬────────────────────────────┐
│ ROLE               │ SIZE      │ WEIGHT  │ TRACKING     │ USAGE                      │
├────────────────────┼───────────┼─────────┼──────────────┼────────────────────────────┤
│ Eyebrow Badge      │ 10px / 0.625rem │ 600     │ +0.20em      │ Uppercase server caps/tags │
│ Display 1          │ 24px / 1.5rem   │ 600     │ -0.04em      │ Modal titles, hero metrics │
│ Section Heading    │ 14px / 0.875rem │ 600     │ -0.02em      │ Panel headers, stream name │
│ Body Message       │ 14px / 0.875rem │ 400     │ -0.01em      │ Main chat line items       │
│ Micro Metadata     │ 11px / 0.6875rem│ 500     │ +0.02em (Mono)│ Timestamps, audio bitrate │
│ Keycap Indicator   │ 10px / 0.625rem │ 500     │ 0.00 (Mono)  │ ⌘K, ↵, esc key hints      │
└────────────────────┴───────────┴─────────┴──────────────┴────────────────────────────┘
```

---

## 5. Layout Architecture & Workspace Re-Engineering

### 5.1 Elimination of the Discord 3-Column Trap
```
DISCORD LEGACY PATTERN (BANNED):
[72px Server Rail] ── [240px Channel Tree] ── [Message Stream + Pill Input] ── [Members]

WAVETALK ACOUSTIC WORKSTATION ARCHITECTURE:
┌───────────────────────────────────────────────────────────────────────────────┐
│ [TOP FLOATING ISLAND DOCK]                                                    │
│ ⟡ WaveTalk ── [Workspace: Acuity Engineering ▾] ── [Channel: #telemetry] ── [⌘K Quick Switcher] │
├──────────────────────────────┬────────────────────────────────────────────────┤
│ LEAN CONTEXT DOCK (220px)    │ PRIMARY WORKSPACE CANVAS (1fr)                 │
│                              │                                                │
│ • Quick Channels             │ ┌────────────────────────────────────────────┐ │
│   ├ [~] core-stream          │ │ ACTIVE AUDIO STAGE (Collapsible Telemetry) │ │
│   ├ [~] architecture         │ │ [Avatar 1 |||\|||] [Avatar 2 ||||||||]     │ │
│   └ [∿] frequency-lab (Live) │ └────────────────────────────────────────────┘ │
│                              │                                                │
│ • Direct Frequencies         │ ┌────────────────────────────────────────────┐ │
│   ├ @alex [active 3m ago]    │ │ STREAM MESSAGES (Double-Bezel Thread Cards)│ │
│   └ @elena [in voice]        │ │                                            │ │
│                              │ └────────────────────────────────────────────┘ │
│                              │ ┌────────────────────────────────────────────┐ │
│                              │ │ COMMAND BAR INPUT (Integrated Raycast-bar) │ │
│                              │ └────────────────────────────────────────────┘ │
└──────────────────────────────┴────────────────────────────────────────────────┘
```

### 5.2 Layout Principles
1. **Top Floating Breadcrumb & Workspace Switcher:**
   - Instead of a left rail of circles, the active Workspace/Server is controlled by a top glass pill: detached, centered or left-aligned, displaying `[Workspace Icon + Name ▾] / [Channel Name]`.
   - Clicking opens an instant fuzzy-search Command Palette (`⌘K`) allowing 100ms switching between servers, channels, and DMs without lifting hands from the keyboard.
2. **Lean Context Dock (220px):**
   - Channel list is clean, borderless, and quiet.
   - Text channels use the wave strake symbol `[~]` instead of `#`.
   - Voice/Audio channels use the live frequency symbol `[∿]`. When active, it displays a microscopic 3-bar animated equalizer.
3. **Responsive Collapse:**
   - Below `1024px`, the Lean Context Dock auto-collapses into a floating left slide-over drawer triggered by a micro-switch.
   - Section heights always use `min-h-[100dvh]` — never `h-screen` (preventing iOS Safari viewport jumping).

---

## 6. Haptic Component Specifications (Awwwards-Tier)

### 6.1 The "Doppelrand" (Double-Bezel) Card Architecture
Used for message groups, modals, server dialogs, and audio cards:
* **Outer Shell:**
  - Background: `bg-[#0F1217]`
  - Border: `ring-1 ring-white/[0.07]`
  - Padding: `p-1.5`
  - Radius: `rounded-2xl` (`16px`)
* **Inner Core:**
  - Background: `bg-[#151921]`
  - Inner Highlight: `shadow-[inset_0_1px_1px_rgba(255,255,255,0.08)]`
  - Radius: `rounded-[calc(1rem-0.375rem)]` (`10px` concentric curve)
  - Content padding: `p-4`

### 6.2 Dynamic Waveform Audio Stage (The "Wave" Core)
Replacing Discord's static avatar circles with green outlines:
* **Real-Time Soundwave Telemetry:** Each speaking participant is represented inside a sleek titanium capsule featuring a real-time 16-bar SVG/Canvas waveform visualizer powered by LiveKit's audio frequency analyzer.
* **Speaking State:** As audio amplitude rises, the waveform bars dynamically scale in height (`scale-y-[amplitude]`) in Electric Teal (`#0EA5E9`) with a soft localized radial ambient glow.
* **Quiet State:** When muted, bars flatten to subtle 2px dashes in `Text Low-Contrast` (`#475569`).

### 6.3 Command Bar Input (Replacing the Discord Pill)
* **Structure:** A unified command workstation anchored at the canvas base with a hairline double-bezel.
* **Prefix Indicator:** Displays an interactive mode indicator (`[ ⌘ STREAM ]` or `[ ∿ VOICE-MEMO ]`).
* **Actions:**
  - Upload is drag-and-drop anywhere onto the canvas or typing `/file`.
  - Slash command autocomplete (`/invite`, `/topic`, `/clear`, `/leave`).
  - Send button uses the **Button-in-Button** architecture: An Electric Teal pill with a nested circular chevron wrapper (`w-6 h-6 rounded-full bg-white/20 flex items-center justify-center`).

### 6.4 Button-in-Button & Island Interaction
* **Standard Button:** `rounded-full px-5 py-2.5 text-xs font-medium tracking-tight`.
* **Micro-interaction:** Hover triggers `active:scale-[0.98]` physical depression; trailing nested icons translate `group-hover:translate-x-0.5 group-hover:-translate-y-0.5`.

---

## 7. Motion Choreography & Spring Physics

Motion in WaveTalk is calibrated to feel like physical hardware with mass, tension, and damping.

### 7.1 Motion Parameters
* **Spring Dynamics:** `stiffness: 120, damping: 20, mass: 1`
* **Custom Cubic-Bezier (CSS Fallback):** `cubic-bezier(0.16, 1, 0.3, 1)` (Zero linear easing permitted).
* **Duration:** Interaction states resolve in `150ms – 240ms`; major panel expansions in `400ms`.

### 7.2 Staggered Cascade Reveals
* Channel items and chat messages do not mount simultaneously. When a channel opens, child items slide in with a 20ms staggered delay:
  - Item 0: `opacity: 0, translateY: 8px` → `opacity: 1, translateY: 0` (delay: 0ms)
  - Item 1: delay 25ms
  - Item 2: delay 50ms

### 7.3 Performance Guardrails
* **Transform & Opacity Only:** Never animate `width`, `height`, `top`, or `margin`.
* **Backdrop Blur Discipline:** `backdrop-blur-md` is reserved exclusively for fixed/sticky floating headers and floating docks. It is **banned** on continuously scrolling containers to ensure 120fps fluid scrolling on mobile GPUs.

---

## 8. Anti-Patterns & Banned AI/Discord Clichés

```
┌──────────────────────────────────────────────┬──────────────────────────────────────────────┐
│ BANNED (NEVER IMPLEMENT)                     │ APPROVED (WAVETALK MANDATE)                  │
├──────────────────────────────────────────────┼──────────────────────────────────────────────┤
│ 72px left vertical rail of server circles    │ Top Floating Island + Quick Switcher (⌘K)    │
│ Hashtag '#' prefixed channel names           │ Clean typography with stream strake '[~]'    │
│ Discord blurple (#5865F2) and #2B2D31 grays  │ Titanium Obsidian (#090B0E) + Electric Teal  │
│ Pure black (#000000) surfaces                │ Anodized Zinc-950 and Charcoal surfaces      │
│ Inter, Roboto, Arial, or generic serifs      │ Geist Sans & Geist Mono pairings             │
│ Green glowing rings around circular avatars  │ Dynamic Haptic Waveform frequency bars       │
│ Oversaturated AI neon button glows           │ Subtle inset highlight shadows + Doppelrand  │
│ Clunky floating pill input with giant '+'    │ Integrated Command Bar with slash commands   │
│ Emojis in systemic navigation and titles     │ Precise geometric icons (Phosphor / Remix)   │
│ AI copywriting ("Seamless", "Elevate")       │ Technical, direct telemetry language         │
└──────────────────────────────────────────────┴──────────────────────────────────────────────┘
```

---

## 9. Implementation Migration Roadmap

```mermaid
flowchart TD
    A["Current State: Discord Clone"] --> B["Phase 1: Token & Theme Cleanse"]
    B --> C["Phase 2: Navigation & Top Island Dock"]
    C --> D["Phase 3: Doppelrand Component Overhaul"]
    D --> E["Phase 4: Dynamic Waveform Stage & Command Input"]
    E --> F["Phase 5: Motion & Haptic Polish"]

    B -.->|"Kill #1E1F22, #2B2D31, #5865F2\nInject Canvas Obsidian & Electric Teal"| C
    C -.->|"Replace 72px rail with Floating Dock\nIntegrate ⌘K Quick Switcher"| D
    D -.->|"Convert chat-item & server-sidebar\ninto Double-Bezel nested architecture"| E
    E -.->|"LiveKit Frequency Visualizer\nCommand Bar replacement for chat-input"| F
```

1. **Phase 1 (Theme Cleanse):** Update `tailwind.config` / `globals.css` with the Obsidian & Electric Teal matrix; replace all hardcoded `#1E1F22`, `#2B2D31`, `#313338` in components.
2. **Phase 2 (Navigation Re-architecture):** Deprecate `navigation-sidebar.tsx` (the 72px rail); construct the `FloatingIslandDock` with Workspace Breadcrumb & Command Palette.
3. **Phase 3 (Component Precision):** Re-skin `chat-item.tsx` and `server-sidebar.tsx` with Doppelrand cards and `Geist Mono` timestamps.
4. **Phase 4 (Audio Telemetry & Command Bar):** Upgrade `audio-room.tsx` / `media-room.tsx` with SVG amplitude waveform visualizers; rebuild `chat-input.tsx` into a Command Bar.
5. **Phase 5 (Verification & Motion):** Calibrate spring animations and test responsive viewports across desktop and mobile.
