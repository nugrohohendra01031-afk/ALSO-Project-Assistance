# ADR-0001 — Computational technology strategy (TypeScript, Rust, C++, GPU, Python)

**Status:** AGREED — owner decision, recorded 2026-12-23
**Scope:** ALSO Project Assistant and future ALSO engineering tools (document review, geometry, BIM/IFC, engineering computation)
**Not changed by this decision:** hosting (Firebase Hosting at https://also-project-assistance.web.app only; no Vercel), the free Firebase Spark plan, authentication, Firestore rules, and the current plain HTML/JavaScript app structure.

## 1. Decision

| Language / technology | Role in ALSO |
|---|---|
| **TypeScript / JavaScript** | Primary application language: user interface, application state, business logic, browser integration, communication with backend services. |
| **Rust → WebAssembly** | Preferred language for **new** performance-critical modules: computational geometry, complex annotation processing, vector operations, spatial indexing, intersections and collision detection, large-scale document processing, IFC/BIM computational components, numerical algorithms, CPU-heavy engineering computation. Compiled to WebAssembly (WASM) for in-browser use, behind a small, documented TypeScript interface. |
| **C++ (native or → WebAssembly)** | Specialised high-performance engine **where a mature C++ library gives a clear advantage** (for example established geometry, graphics or numerical libraries), where native performance is required, or where proven C++ engineering algorithms can be reused. |
| **WebGPU / WebGL** | Graphics-intensive rendering and workloads that benefit from GPU acceleration (large drawings, 3D models). |
| **Python** | Engineering scripts, data analysis, prototyping, automation, test utilities and scientific exploration. **Not** the default foundation for the application's graphics or computational engines. |

## 2. Reasoning

- ALSO is meant to grow into an engineering platform: large drawings, complex PDF markups, vector geometry, IFC/BIM models, 3D geometry, collision detection, structural calculations and large datasets. Those workloads need predictable, near-native speed in the browser and on a server.
- Rust gives that speed with memory safety and compiles cleanly to WebAssembly, which runs on the existing static hosting with no paid backend.
- C++ is kept for the cases where the best available engineering or graphics library is already written in C++; rewriting such a library in Rust would cost more than it returns.
- TypeScript stays the single language of the interface and application logic, so the app remains one codebase that is easy to change.
- Python is excellent for analysis and scripting but would add a server runtime (not available on the Spark plan) and is slower for interactive geometry in the browser.

## 3. Principle: measure first, then move

1. **Make the feature reliable in JavaScript first.** Rust or C++ is not added to a feature just to use it.
2. **Measure.** A module moves to Rust/C++/WASM or GPU only when a measured bottleneck shows it is needed (for example frame time, processing time on a realistic drawing, memory use on a tablet).
3. **Do not rewrite stable JavaScript** that already meets its performance target.
4. **One interface per engine.** Each computational engine exposes a small TypeScript-facing interface (inputs, outputs, errors) and can be developed and tested independently of the UI.

Applied to the current work: the Stage A document markup workspace stays in JavaScript. Candidates to measure later are hit-testing and spatial indexing of many markups on very large sheets, length/area measurement with scale calibration on dense vector drawings, and PDF vector extraction for snapping.

### Measurement, 2026-12-24: PDF page drawing (C++ in WebAssembly vs PDF.js)

Owner asked whether Rust or C++ would make document viewing smooth. Measured on a synthetic CAD-like A1 sheet (~20 000 drawing operations: grid, rooms, hatching, arcs, 1 800 labels), same machine, one page:

| Page size drawn | PDF.js 6.5.438 (browser canvas engine, Skia) | PDFium (C++) in WebAssembly, `@embedpdf/pdfium` 2.15.1 (MIT; PDFium BSD/Apache) |
|---|---|---|
| Fit width, 1800 × 1271 px, first time | 271 ms | 522 ms |
| Same page again | 88 ms | 308 ms |
| Thumbnail 110 px (other pages) | 160–210 ms | 130–160 ms |
| Zoom 1.5×, 2700 × 1907 px | 83 ms | 689 ms |
| Zoom 3×, 4121 × 2911 px | 67 ms | 1 081 ms |

PDF.js already hands the pixel work to the browser's own C++ graphics engine; a WebAssembly renderer draws every pixel itself on one CPU core and is 2 to 16 times slower at screen and zoom sizes (it also adds ~4.6 MB of download). MuPDF in WebAssembly is AGPL (the whole app would have to be published, or a paid licence bought). hayro (Rust) is at version 0.10 and not yet mature. Decision: keep PDF.js. The measured cause of the lag was where and how often pages were drawn (on the screen's own thread, every thumbnail at open, nothing kept), fixed in JavaScript: PDF.js's renderer worker (OffscreenCanvas), one shared engine worker, thumbnails only when on screen, page pictures kept in the browser. Revisit if a page still takes over 1 s to draw on the owner's tablet after these changes, or if a Rust renderer reaches 1.0 and beats PDF.js on the same test.

## 4. Layers and boundaries

```
1. Application & presentation   TypeScript/JavaScript UI, state, i18n, themes
2. Document & data              Local storage (IndexedDB), Firestore metadata, document revisions
3. Geometry & graphics engine   Rust/C++ → WASM; WebGPU/WebGL rendering
4. Engineering computation      Rust/C++ → WASM (browser) or native (server, when an approved backend exists)
5. Backend & communication      Firebase Auth/Firestore today; any new backend needs owner approval
```

- Layers talk through explicit interfaces; the UI never reaches into an engine's internals.
- Engines receive plain data (numbers, arrays, typed buffers) and return plain data; they do not touch the DOM, Firebase or storage.
- Original documents are never modified by any layer; markups, measurements and results are stored separately.

## 5. Constraints that still apply

- No new paid infrastructure (Blaze plan, Cloud Functions, Firebase Storage, other providers) without explicit owner approval.
- No new production hostname, preview URL or alternative hosting; production stays at https://also-project-assistance.web.app.
- A WASM module must be served from the existing Firebase Hosting site and be versioned like other code files.

## 6. Review trigger

Revisit this decision if: a browser platform change removes WebAssembly or WebGPU support targets; the hosting or Firebase plan changes; or a measured workload cannot meet its target in any of the listed technologies.
