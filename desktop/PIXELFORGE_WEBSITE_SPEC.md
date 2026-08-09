# PIXELFORGE — Complete Website Build Spec
## Copy-paste this entire file into any AI to rebuild Pixelforge as a web app

---

## 1. OVERVIEW

**App:** Pixelforge — Image Optimization Studio  
**Original:** macOS Electron desktop app (privacy-first, runs entirely on-device)  
**Goal:** Rebuild as a web application (client-side or with a lightweight server)  
**Engine:** Drag-drop images → choose compression settings → download optimized versions  
**Key feature:** Lossy PNG quantization (TinyPNG-level, 40-90% reduction) using color palette reduction

---

## 2. APP FLOW DIAGRAM

```mermaid
flowchart TD
    A[User opens app] --> B[Loading Screen<br/>4s animation with logo + progress bar]
    B --> C[Empty State<br/>Drop zone with dashed border]
    C --> D{User action?}
    
    D -- "Drag & drop image(s)" --> E[Read files as data URLs]
    D -- "Click Browse/Open" --> E
    
    E --> F[Show File List<br/>with thumbnails, names, sizes]
    F --> G[Select format & settings<br/>in right sidebar]
    
    G --> H{Click Optimize?}
    H -- No --> F
    H -- Yes --> I[Processing...<br/>Progress bar fills per file]
    
    I --> J[Sharp pipeline per file:<br/>decode → transform → encode]
    J --> K{Format = PNG<br/>AND PNG optimize ON?}
    K -- Yes --> L[Lossy quantization<br/>image-q: palette + dithering]
    K -- No --> M[Standard sharp conversion<br/>jpeg/png/webp with quality]
    
    L --> N[Show results: file list with<br/>compression ratio + savings]
    M --> N
    
    N --> O[User actions:]
    O --> P[Download individual files]
    O --> Q[Download ALL as ZIP]
    O --> R[Add to history]
    O --> S[Undo / re-optimize]
    
    P --> T[Done]
    Q --> T
    R --> F
    S --> F
```

---

## 3. UI LAYOUT (3-Column macOS-Style)

```
┌──────────────────────────────────────────────────────────────┐
│ macOS-styled Title Bar (38px)                                │
│ [Native traffic lights]  [Logo + "Pixelforge"]  [Tool icons]│
├──────┬─────────────────────────────────┬────────────────────┤
│ Left │                                 │                    │
│ Side │         WORKSPACE               │    Right Sidebar   │
│ Bar  │                                 │    (280px fixed)   │
│ 60px │  ┌─ Drop Zone (dashed border) ─┐│    ──────────────  │
│      │  │  [Large app icon centered]  ││    Output Format   │
│ [⛯]  │  │  "Drop images here"         ││    [Original] [JPEG]│
│ [⚙]  │  │  "or click to browse"       ││    [PNG] [WebP]   │
│ [⏱]  │  │  [Browse Files button]      ││    ──────────────  │
│      │  └──────────────────────────────┘│    Quality Slider │
│      │                                  │    0────────100    │
│      │  OR (when files loaded):         │    Current: 85%    │
│      │  ┌─ File List ─────────────────┐│    ──────────────  │
│      │  │ [Thumb] filename.jpg 4.2MB ││    PNG Optimizer   │
│      │  │          Remove [Download] ││    Panel           │
│      │  └─────────────────────────────┘│    (4 presets +    │
│      │                                  │     sliders +     │
│      │  OR (when previewing):           │     toggles)      │
│      │  ┌─ Image Preview ────────────┐│    ──────────────  │
│      │  │   [Image centered]  [×]    ││    Strip Metadata  │
│      │  └────────────────────────────┘│    Optimize Colors │
│      │                                  │    Progressive    │
│      │  OR (history view):              │    ──────────────  │
│      │  ┌─ History List ────────────┐│    STATS PANEL      │
│      │  │ 5 files — 2 min ago 68%  ││    Orig: 12.4 MB    │
│      │  └─────────────────────────────┘│    Opt: 3.8 MB     │
│      │                                  │    Saved: 69%     │
│      │                                  │    ──────────────  │
│      │                                  │  [⚡ Optimize All] │
│      │                                  │  [📥 Download All] │
└──────┴─────────────────────────────────┴────────────────────┘
```

---

## 4. COMPONENT DETAILS

### 4.1 Loading Screen
- Full-screen black overlay with `z-index: 9999`
- Animated app logo (200×200, rounded, with glow shadow)
- Title: "PixelForge" (48px, font-weight 300, letter-spacing -1px)
- Tagline: "IMAGE PROCESSING STUDIO" (13px, letter-spacing 4px, grey)
- Gradient progress bar (indigo→purple gradient, 4s animation)
- After 4s: fade out loading screen → show main app (`.hidden` toggle)

### 4.2 macOS Title Bar
- Height: **38px** (standard macOS unified toolbar)
- Glass effect: `backdrop-filter: blur(20px) saturate(180%)`
- **Left:** Native macOS traffic lights (red/yellow/green circles) — use system chrome
- **Center:** 16px app icon + "Pixelforge" text (13px, grey, font-weight 500)
- **Right toolbar buttons:**
  - 📂 Open Files (folder-open icon)
  - Separator (1px line)
  - ↩️ Undo (undo icon)
  - ↪️ Redo (redo icon)
  - Separator
  - ⬇ Download (download icon, disabled until optimized)
- Tool buttons: 32×28px, border-radius 6px, grey text, green hover, no border

### 4.3 Left Sidebar (60px)
- Three vertically stacked icon buttons (44×44px, rounded 8px)
- Icons (Lucide): `zap` (default active), `settings`, `clock`
- Click switches view between optimizer, settings, and history
- Active state: green accent background

### 4.4 Workspace / Drop Zone
- Dashed border (`2px dashed rgba(34,197,94,0.08)`), rounded 12px
- **Empty state:** Centered app icon (96×96), "Drop images here" heading, "or click to browse" subtext
- **Browse button:** Green background (`#22c55e`), 10px 24px padding, rounded 8px
- **Drag-over state:** Green border, subtle green background, scale(1.02) transform
- Hidden input: `<input type="file" multiple accept="image/*">`

### 4.5 File List
- Appears after files are loaded (hidden by default)
- Each file item: Flex row, 12px padding, dark panel background, rounded 8px
- **Left:** 60×60 icon/thumbnail with image
- **Middle:** File name (14px bold), size (12px grey), optimization stats (green)
- **Right:** Remove button + Download button (if optimized)
- Scrollable overflow

### 4.6 Image Preview
- Full-width area showing selected image centered
- "Close" button (absolute top-right, 32×32, dark rounded)
- Image constrained to `max-width: 100%; max-height: 100%; object-fit: contain`
- Click outside image or press Escape to close

### 4.7 Right Sidebar (280px)
**Output Format selector:** 4 buttons side-by-side (Original, JPEG, PNG, WebP)
- Active format gets green background + white text
- Transition on all interactive elements (100ms ease)

**Quality Slider:**
- Range 1-100, default 85
- Current value shown in green next to slider
- Custom styled thumb (16px green circle with glow shadow)
- Track: 6px height, dark background

**Resolution note:** Green badge "Original Resolution Preserved" + info text

**PNG Optimizer Panel:**
- Title with gradient badge "40-90% REDUCTION"
- **4 Preset buttons** (2×2 grid):
  | Preset | Colors | Dither | Reduction |
  |--------|--------|--------|-----------|
  | High Quality | 256 | 0.8 | ~40-65% |
  | Balanced ★ | 128 | 0.5 | ~55-75% |
  | Small File | 64 | 0.3 | ~65-82% |
  | Tiny | 32 | 0.0 | ~75-90% |
- **Color Palette slider:** 4-256 (step 4), default 128
- **Dithering slider:** 0-1 (step 0.05), default 0.5
- **Toggles:** Strip Metadata (default ON), Flatten Transparency (default OFF)
- **Advanced Options** collapsible section: Max Width slider (0-4000px)
- Info bar at bottom: "Uses lossy color quantization (same as TinyPNG)"

**Advanced settings (regular):**
- Strip Metadata toggle (default ON)
- Optimize Colors toggle (default ON)
- Progressive JPEG toggle (default OFF)

**Stats Panel (bottom of sidebar, fixed):**
- 2×2 grid showing:
  - Original Size (formatted)
  - Optimized Size (formatted)
  - Space Saved (%)
  - Files count
- **Optimize Assets button:** Full width, green, 14px padding, zap icon
- **Download All button:** Full width, green, appears after optimization
- **Progress bar:** 4px height, hidden by default, fills via CSS transition

### 4.8 Success Message
- Slides in from top (`slideIn` keyframe animation, 0.3s)
- Green checkmark in circle + "Optimization Complete!" title + detail text
- Dismisses automatically or on next action

### 4.9 History Panel
- Shows past optimization batches with thumbnails
- Each entry: icon + "X file(s) — X min ago" + savings percentage badge
- Empty state: "No optimization history yet"

---

## 5. IMAGE PROCESSING PIPELINE

```
Input Image
    │
    ▼
Read as data:URL (base64)
    │
    ▼
Choose output format:
    ├─ Original → detect MIME type
    ├─ JPEG → sharp().jpeg({ quality, progressive, mozjpeg: true })
    ├─ PNG → sharp().png({ compressionLevel: 9, adaptiveFiltering: true })
    └─ WebP → sharp().webp({ quality, effort: 6 })
          │
          ▼
    PNG + optimize ON?
    ├─ NO → Apply format options + strip metadata → encoded buffer
    └─ YES → Lossy quantization pipeline:
              1. Decode to raw RGBA via sharp
              2. Build palette via image-q (WuQuant algorithm)
              3. Apply palette with Floyd-Steinberg dithering
              4. Re-encode as indexed-color PNG (palette: true)
              5. Strip metadata → final buffer
          │
          ▼
    Return: { outputBase64, metadata: { outputSize, width, height, compressionRatio } }
```

---

## 6. DEPENDENCIES & CDN LINKS

### Runtime (web version):
```html
<!-- Lucide Icons -->
<script src="https://unpkg.com/lucide@latest"></script>

<!-- JSZip for batch download -->
<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>

<!-- Google Fonts -->
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
```

### Processing (Node.js server required):
```json
{
  "dependencies": {
    "sharp": "^0.35.3",
    "image-q": "^4.0.0"
  }
}
```

### For pure client-side (no server):
- **WebP/JPEG:** Use Canvas API (`toDataURL('image/webp', quality)`)
- **PNG quantization:** Use `pngquant` WASM or `squoosh` WASM
- **Metadata stripping:** Not possible in browser (need server)

---

## 7. CSS DESIGN SYSTEM

### Variables
```css
:root {
  --bg-window: #000000;
  --bg-panel: rgba(10,10,10,0.72);
  --bg-toolbar: rgba(5,5,5,0.85);
  --bg-modal: rgba(15,15,15,0.92);
  --bg-input: #0a0a0a;
  --bg-hover: rgba(34,197,94,0.04);
  --bg-active: rgba(34,197,94,0.08);
  --bg-accent-subtle: rgba(34,197,94,0.12);
  --border-subtle: rgba(34,197,94,0.06);
  --border-medium: rgba(34,197,94,0.08);
  --border-input: rgba(34,197,94,0.08);
  --text-primary: #e5e5ea;
  --text-secondary: #d1d1d6;
  --text-tertiary: #98989d;
  --text-label: #8e8e93;
  --text-disabled: #636366;
  --accent: #22c55e;
  --accent-hover: #4ade80;
  --success: #22c55e;
  --warning: #eab308;
  --error: #ef4444;
}
```

### Glass effect pattern
```css
.glass-toolbar {
  background: var(--bg-toolbar);
  backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid var(--border-subtle);
}
```

### Animations
```css
@keyframes slideIn {
  from { transform: translateY(-10px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.03); }
}
```

### Custom range slider
```css
input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px; height: 16px;
  background: var(--accent);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 0 10px rgba(34,197,94,0.4);
}
```

### Custom toggle switch
```css
.toggle { width: 44px; height: 24px; background: #636366; border-radius: 12px; cursor: pointer; }
.toggle.active { background: var(--accent); }
.toggle-knob { width: 20px; height: 20px; background: white; border-radius: 50%; left: 2px; top: 2px; }
.toggle.active .toggle-knob { left: 22px; }
```

---

## 8. SUPPORTED FORMATS

| Input | Output Options |
|-------|---------------|
| JPG/JPEG | Original, JPEG, PNG, WebP |
| PNG | Original, JPEG, PNG, WebP |
| GIF | Original, JPEG, PNG, WebP |
| WebP | Original, JPEG, PNG, WebP |
| SVG | Original, JPEG, PNG, WebP |
| BMP | Original, JPEG, PNG, WebP |
| AVIF | Original, JPEG, PNG, WebP |

---

## 9. STATE MANAGEMENT

```javascript
// Global state (no framework — vanilla JS)
let files = [];              // Array of { name, data (dataURL), size, type }
let optimizedFiles = [];     // Array of results (one per file) or errors
let history = [];            // Array of past optimization entries
let settings = {
    format: 'original',      // 'original' | 'jpeg' | 'png' | 'webp'
    quality: 85,             // 1-100
    stripMetadata: true,
    optimizeColors: true,
    progressiveJpeg: false,
    pngOptimize: true,       // Enable lossy PNG quantization
    pngQuality: 'balanced',  // 'high' | 'balanced' | 'low' | 'tiny'
    pngColors: 128,          // Color palette size (4-256)
    pngDither: 0.5,          // Dithering strength (0-1)
    pngStripMeta: true,
    pngFlattenAlpha: false,
    pngMaxWidth: 0           // 0 = no limit
};
```

---

## 10. KEY FUNCTIONS (to implement)

| Function | Purpose |
|----------|---------|
| `handleFiles(fileList)` | Process dropped/selected files, read as data URLs |
| `updateUI()` | Toggle between empty/file-list/preview states |
| `showPreview(index)` | Show full-size preview of a file |
| `removeFile(index)` | Remove file from list |
| `optimizeFiles()` | Process all files through compression pipeline |
| `compressSingle(file, settings)` | Compress one file with chosen settings |
| `downloadFile(index)` | Download individual optimized file |
| `downloadAll()` | Download all as ZIP |
| `formatBytes(bytes)` | Format file size (B, KB, MB) |
| `addToHistory()` | Save optimization batch to history |
| `toggle(toggleElement)` | Toggle switch UI state |

---

## 11. FILE SIZE FORMATTING

```javascript
function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)) + ' ' + sizes[i];
}
```

---

## 12. OUTPUT FORMAT (per file)

```javascript
// Success response
{
    success: true,
    outputBase64: "data:image/jpeg;base64,...",
    metadata: {
        outputSize: 123456,       // bytes
        width: 1920,
        height: 1080,
        quality: 85,
        originalSize: 500000,     // bytes
        compressionRatio: "75.3%" // savings %
    }
}

// Error response
{
    success: false,
    error: "Error message here"
}
```

---

## 13. ZIP DOWNLOAD

```javascript
async function downloadAll() {
    const zip = new JSZip();
    optimizedFiles.forEach((opt, i) => {
        if (opt && opt.success) {
            const ext = opt.outputBase64.split(';')[0].split('/')[1];
            zip.file(`optimized-${i}.${ext}`, opt.outputBase64.split(',')[1], { base64: true });
        }
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'pixelforge-optimized.zip';
    link.click();
    URL.revokeObjectURL(link.href);
}
```

---

## 14. PNG QUANTIZATION ALGORITHM (for server/Node.js)

```javascript
// Using image-q v4 + sharp
const { buildPalette, applyPalette, utils: iqUtils } = require('image-q');

async function optimizePng(pngBuffer, opts) {
    const { quality='balanced', colours=128, dither=0.5,
            stripMetadata=true, flattenAlpha=false, maxWidth=0 } = opts;

    // 1. Resize if needed
    let pipeline = sharp(pngBuffer);
    if (maxWidth > 0) pipeline = pipeline.resize({ width: maxWidth, fit: 'inside' });

    // 2. Decode to raw RGBA
    const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    // 3. Create PointContainer for image-q
    const pointContainer = iqUtils.PointContainer.fromUint8Array(new Uint8Array(data), info.width, info.height);

    // 4. Flatten alpha if requested
    if (flattenAlpha) { /* merge alpha onto white background */ }

    // 5. Build palette (WuQuant)
    const palette = await buildPalette([pointContainer], {
        colorDistanceFormula: 'euclidean-bt709',
        paletteQuantization: 'wuquant',
        colors: Math.min(colours, 256)
    });

    // 6. Apply palette with dithering
    const quantized = await applyPalette(pointContainer, palette, {
        colorDistanceFormula: 'euclidean-bt709',
        imageQuantization: dither > 0 ? 'floyd-steinberg' : 'nearest'
    });

    // 7. Convert back to raw buffer
    const rawOut = new Uint8Array(quantized.getWidth() * quantized.getHeight() * 4);
    quantized.getPointArray().forEach((p, i) => {
        rawOut[i*4] = p.r; rawOut[i*4+1] = p.g;
        rawOut[i*4+2] = p.b; rawOut[i*4+3] = p.a;
    });

    // 8. Re-encode as indexed PNG
    return sharp(rawOut, { raw: { width: quantized.getWidth(), height: quantized.getHeight(), channels: 4 } })
        .png({ compressionLevel: 9, palette: true, colours: Math.min(colours, 256), effort: 10 })
        .toBuffer();
}
```

---

## 15. BUILD OPTIONS (for website)

### Option A: Pure client-side (no server)
- **Formats:** JPEG (canvas `toDataURL`), WebP (canvas), PNG basic
- **PNG quantization:** Use `@squoosh/lib` WASM or `pngquant` WASM from CDN
- **Metadata:** Cannot strip in browser
- **Pros:** Zero infrastructure, works offline
- **Cons:** Limited PNG optimization

### Option B: Serverless (Vercel/Netlify Edge)
- Deploy sharp pipeline as serverless function
- Client sends data URL, server returns optimized version
- Costs: ~$0.30/1M requests on Vercel

### Option C: Full server (Node.js + Express)
- Same sharp pipeline as original Electron app
- POST `/optimize` endpoint with multipart/form-data
- Returns optimized file with compression metadata

### Option D: WebAssembly with Squoosh
- Compile `@squoosh/cli` codecs to WASM
- Client-side processing with near-native speed
- Best for privacy (no upload needed)

---

## 16. EVENT HANDLERS CHECKLIST

- [ ] `browseBtn.click` → open file picker
- [ ] `fileInput.change` → `handleFiles(e.target.files)`
- [ ] `dropZone.dragover` → add `.drag-over` class
- [ ] `dropZone.dragleave` → remove `.drag-over`
- [ ] `dropZone.drop` → `handleFiles(e.dataTransfer.files)`
- [ ] `qualitySlider.input` → update display + settings
- [ ] `formatBtn.click` → toggle active format
- [ ] Preset buttons click → update sliders + settings
- [ ] All sliders `.input` → update display values
- [ ] All toggles `.click` → toggle active class + settings
- [ ] `optimizeBtn.click` → run `optimizeFiles()`
- [ ] `downloadBtn.click` / `downloadAllBtn.click` → `downloadAll()`
- [ ] Sidebar icons `.click` → switch views
- [ ] `previewClose.click` → close preview
- [ ] `imagePreview.click` (on background) → close preview
- [ ] `keydown Escape` → close preview
- [ ] `undoBtn.click` → clear optimized results
- [ ] `redoBtn.click` → (placeholder)

---

## 17. ORIGINAL STYLES QUICK REFERENCE

| Element | Background | Border | Radius | Height | Key Props |
|---------|-----------|--------|--------|--------|-----------|
| Title bar | `rgba(5,5,5,0.85)` + blur | Bottom 1px subtle | — | 38px | flex, drag |
| Left sidebar | `rgba(5,5,5,0.85)` | Right 1px subtle | — | — | 60px width |
| Right sidebar | `rgba(10,10,10,0.72)` | Left 1px medium | — | — | 280px width |
| Drop zone | `#000000` | Dashed medium | 12px | flex 1 | 2px border |
| File item | `rgba(10,10,10,0.72)` | 1px medium | 8px | — | 12px padding |
| Browse btn | `#22c55e` | None | 8px | — | 10px 24px |
| Optimize btn | `#22c55e` | None | 8px | — | 14px padding |
| Stat item | `rgba(10,10,10,0.72)` | 1px medium | 8px | — | centered text |
| History item | `rgba(34,197,94,0.08)` | — | 12px | — | 12px padding |

---

## 18. LUCIDE ICONS USED

| Icon Name | Usage |
|-----------|-------|
| `folder-open` | Open files button (title bar) |
| `undo` | Undo button |
| `redo` | Redo button |
| `download` | Download button |
| `zap` | Left sidebar optimizer icon, Optimize button |
| `settings` | Left sidebar settings icon |
| `clock` | Left sidebar history icon |
| `file-image` | History item fallback icon |

---

## 19. TEXT CONTENT (all copy)

```
"Pixelforge"              — App name (title bar)
"PixelForge"              — Brand name (loading screen)
"IMAGE PROCESSING STUDIO" — Tagline (loading screen)
"v1.0.0"                  — Version (loading screen)
"Drop images here"        — Empty drop zone heading
"or click to browse"      — Empty drop zone subtext
"Browse Files"            — Browse button
"Optimization Settings"   — Right sidebar header
"Configure how your assets will be optimized" — Sidebar subtitle
"Output Format"           — Format section label
"Original" / "JPEG" / "PNG" / "WebP" — Format buttons
"Quality"                 — Quality section label
"Compression Level"       — Slider label
"Resolution"              — Resolution section label
"Original Resolution Preserved" — Resolution badge
"Images are never resized..." — Resolution info text
"🎨 PNG Optimizer"        — PNG panel title
"40-90% REDUCTION"        — PNG badge
"Color Palette"           — PNG slider label
"Dithering Strength"      — PNG slider label
"Strip Metadata"          — Toggle label
"Flatten Transparency"    — Toggle label
"Advanced Options"        — Collapsible section
"Max Width (px)"          — Advanced slider
"No limit"                — Default max width display
"Uses lossy color quantization..." — Info bar text
"Advanced"                — Advanced settings section label
"Progressive JPEG"        — Toggle label
"Original Size"           — Stat label
"Optimized Size"          — Stat label
"Space Saved"             — Stat label
"Files"                   — Stat label
"Optimize Assets"         — Optimize button
"Download All"            — Download button
"Remove"                  — File action button
"Download"                — File action button
"Optimization Complete!"  — Success message title
"Optimization History"    — History panel header
"No optimization history yet" — Empty history state
"×"                       — Preview close button
```

---

## 20. ALL HTML IDS (for JS references)

```
#loadingScreen          #appContainer           #documentTitle
#dropZone               #fileList               #fileInput
#browseBtn              #openBtn                #previewImage
#imagePreview           #previewClose           #previewInfo
#optimizationMessage    #messageSubtitle        #historyPanel
#historyList            #qualitySlider          #qualityValue
#stripMetadata          #optimizeColors         #progressiveJpeg
#optimizeBtn            #downloadAllBtn         #downloadBtn
#progressBar            #progressFill           #totalSize
#optimizedSize          #savings                #fileCount
#pngColorsSlider        #pngColorsDisplay        #pngDitherSlider
#pngDitherDisplay       #pngStripMeta           #pngFlattenAlpha
#pngMaxWidthSlider      #pngMaxWidthDisplay      #pngAdvancedToggle
#pngAdvancedBody        #pngOptimizerGroup       #undoBtn
#redoBtn
```

---

*Copy the entire contents of this file and paste into any AI to rebuild Pixelforge as a website.*
