# Task: Cross-Platform Support (Windows + Mac)

---

## 1. Task Overview

### Task Title
**Title:** Add Windows support to CCWrapper Electron app

### Goal Statement
**Goal:** Make CCWrapper build, run, and package correctly on both Windows and macOS. The project will be a public repo and sample app, so cross-platform support is essential. The SDK wrapper (`src/`) is pure Node.js and already platform-agnostic — the work is concentrated in the Electron app (`app/`).

---

## 2. Strategic Analysis & Solution Options

### Problem Context
The app currently runs on macOS. Since this is a public sample repo demonstrating the Claude Code Agent SDK wrapper pattern, Windows users must be able to clone and run it. The issues are small and localized — this is a low-risk task.

### Recommendation
**Direct implementation** — there is only one viable approach (fix the platform-specific gaps). No strategic choice needed.

---

## 3. Project Analysis & Current State

### Technology & Architecture
- **SDK Wrapper (`src/`):** TypeScript 6, Node16 modules, strict mode — pure Node.js, no platform issues
- **Electron App (`app/`):** Electron 35, Next.js 15.3, React 19, electron-builder 26
- **Build:** `tsc` for SDK, `next build` + `tsc -p tsconfig.electron.json` for app
- **Packaging:** electron-builder (config in `app/package.json`)

### Current State — Platform Audit Results

**Already cross-platform (no changes needed):**
- All file paths use `path.join()` — no hardcoded slashes
- `__dirname` usage in `electron/main.ts` is standard CJS (Electron main process)
- `process.platform !== "darwin"` check in `main.ts:122` is correct Electron pattern (keeps app alive on macOS dock click)
- SDK wrapper (`src/`) has zero platform-specific code
- CLI scripts (`src/cli/`) use only `node:` built-ins

**Needs changes:**
1. **`app/package.json` dev script** — uses `wait-on http://localhost:3000 && electron .` with `&&` chaining after `wait-on`. While `npm run` handles `&&` on Windows, the `wait-on` + `&&` + `electron .` pattern inside a `concurrently` command string can be unreliable on Windows cmd. Should use `cross-env` or restructure.
2. **`app/package.json` electron-builder config** — missing Windows targets (`nsis`, `portable`). Currently only has generic `files`/`directories` config.
3. **Root `package.json`** — no `.gitignore` at project root for `dist/`, `node_modules/` etc.
4. **No root `.gitignore`** — build artifacts (`dist/`, `node_modules/`) need to be ignored.

---

## 4. Context & Problem Definition

### Problem Statement
Windows users who clone this repo cannot reliably `npm run dev` in the `app/` directory, and `electron-builder` will not produce a Windows installer without explicit target config.

### Success Criteria
- [ ] `npm run dev` works on Windows (Next.js dev + Electron launches)
- [ ] `npm run build` works on Windows
- [ ] `npm run pack` produces a Windows installer (NSIS) on Windows and a .dmg on macOS
- [ ] No new dependencies beyond `cross-env` (if needed)
- [ ] Root `.gitignore` covers `dist/`, `node_modules/`

---

## 5. Development Mode Context
- New application in active development
- No backwards compatibility concerns
- No existing Windows users to migrate
- Priority: simplicity and correctness

---

## 6. Technical Requirements

### Functional Requirements
- `app/package.json` `dev` script must work on both platforms
- `electron-builder` config must include both `mac` and `win` targets
- Build output paths must work with Windows backslash separators

### Non-Functional Requirements
- **Compatibility:** Windows 10+, macOS 12+
- **No heavy dependencies:** Avoid adding large packages for trivial fixes

### Technical Constraints
- Must not modify `tsconfig.json` files
- Must not change the SDK wrapper (`src/`) — it's already clean
- Electron main process is CommonJS (`tsconfig.electron.json` targets CommonJS)

---

## 7. Data & Database Changes
No database in this project. N/A.

---

## 8. API & Backend Changes
No API routes. N/A.

---

## 9. Frontend Changes
No UI changes required. All changes are in build config and scripts.

---

## 10. Code Changes Overview

### 📂 Current: `app/package.json` scripts
```json
{
  "scripts": {
    "dev": "concurrently -n next,electron \"next dev renderer\" \"wait-on http://localhost:3000 && electron .\"",
    "build": "npm run build:next && npm run build:electron",
    "build:next": "next build renderer",
    "build:electron": "tsc -p tsconfig.electron.json",
    "start": "npm run build && electron .",
    "pack": "npm run build && electron-builder"
  }
}
```

### 📂 After: `app/package.json` scripts + build config
```json
{
  "scripts": {
    "dev": "concurrently -n next,electron \"next dev renderer\" \"wait-on http://localhost:3000 && electron .\"",
    "build": "npm run build:next && npm run build:electron",
    "build:next": "next build renderer",
    "build:electron": "tsc -p tsconfig.electron.json",
    "start": "npm run build && electron .",
    "pack": "npm run build && electron-builder"
  },
  "build": {
    "appId": "com.ccwrapper.app",
    "productName": "CCWrapper",
    "files": [
      "dist-electron/**/*",
      "renderer/out/**/*"
    ],
    "directories": {
      "output": "release"
    },
    "mac": {
      "target": ["dmg"],
      "category": "public.app-category.developer-tools"
    },
    "win": {
      "target": ["nsis", "portable"]
    },
    "nsis": {
      "oneClick": true,
      "perMachine": false
    },
    "linux": {
      "target": ["AppImage"]
    }
  }
}
```

### 📂 New: Root `.gitignore`
```
node_modules/
dist/
*.tsbuildinfo
.DS_Store
Thumbs.db
```

### Key Changes Summary
- [ ] **Change 1:** Add `mac`, `win`, `linux` targets to electron-builder config
- [ ] **Change 2:** Add `nsis` config for Windows installer defaults
- [ ] **Change 3:** Create root `.gitignore` for project-level ignores
- [ ] **Change 4:** Verify `dev` script works on Windows (npm handles `&&` in script values on all platforms via shell)

**Note on the `dev` script:** npm runs scripts through `cmd.exe` on Windows, which supports `&&`. The `concurrently` package is also cross-platform. The `wait-on` package works on Windows. So the current script should work as-is. No `cross-env` needed since we don't set environment variables.

---

## 11. Implementation Plan

### Phase 1: Build Configuration
**Goal:** Update electron-builder config for cross-platform packaging

- [ ] **Task 1.1:** Update `app/package.json` `build` section with platform-specific targets
  - Files: `app/package.json`
  - Details: Add `mac`, `win`, `linux`, and `nsis` configuration blocks

### Phase 2: Project Hygiene
**Goal:** Add missing project-level files

- [ ] **Task 2.1:** Create root `.gitignore`
  - Files: `.gitignore`
  - Details: Ignore `node_modules/`, `dist/`, `.DS_Store`, `Thumbs.db`, `*.tsbuildinfo`

### Phase 3: Validation
**Goal:** Verify everything is correct

- [ ] **Task 3.1:** Run `tsc --noEmit` to verify no type regressions
- [ ] **Task 3.2:** Verify `app/package.json` is valid JSON
- [ ] **Task 3.3:** Review all source files for any remaining platform-specific assumptions

---

## 12. Task Completion Tracking
*(Will be updated during implementation)*

---

## 13. File Structure & Organization

### New Files to Create
```
project-root/
└── .gitignore          # Project-level git ignore
```

### Files to Modify
- [ ] `app/package.json` — Add platform-specific electron-builder targets

### Dependencies to Add
None required.

---

## 14. Potential Issues & Security Review

### Edge Cases
- [ ] **Windows long paths:** Electron apps with deeply nested `node_modules` can hit Windows 260-char path limits. Mitigated by modern npm using flat `node_modules`.
- [ ] **Code signing:** Windows NSIS builds will show "Unknown Publisher" without code signing. Acceptable for a sample/demo app.
- [ ] **Electron auto-update:** Not configured and not needed for a sample app.

### Security Considerations
- No new attack surface. Build config changes only.

---

## 15. Deployment & Configuration
No environment variables needed. No deployment infrastructure.

---

## 17. Notes & Additional Context

### What Was Already Cross-Platform
The codebase was surprisingly clean. The main gap was just the electron-builder packaging config missing Windows targets. The SDK wrapper, CLI tools, Electron main process, preload script, and renderer all use platform-agnostic APIs already.
