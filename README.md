# CCWrapper

A GUI-friendly wrapper around [Claude Code's Agent SDK](https://docs.anthropic.com/en/docs/claude-code/sdk). CCWrapper decouples Claude Code's chat, tool-use, and permission logic from any particular UI framework via a typed EventEmitter interface.

This project is a **sample/reference implementation** showing how to build a desktop application on top of the Claude Code Agent SDK.

## What's Inside

```
CCWrapper/
├── src/                  # SDK wrapper library (the reusable core)
│   ├── core/
│   │   ├── wrapper.ts    # CCWrapper class — typed EventEmitter over the SDK
│   │   ├── types.ts      # Public type definitions
│   │   └── session.ts    # Session listing/retrieval helpers
│   ├── cli/
│   │   ├── demo.ts       # Interactive CLI demo (exercises all features)
│   │   ├── smoke-test.ts # Non-interactive smoke test
│   │   └── smoke-test-tools.ts  # Smoke test with tool use
│   └── index.ts          # Public API exports
│
├── app/                  # Electron desktop app
│   ├── electron/
│   │   ├── main.ts       # Electron main process — creates wrapper, bridges IPC
│   │   └── preload.ts    # Secure context bridge for renderer
│   ├── renderer/
│   │   ├── pages/        # Next.js pages
│   │   ├── components/   # React components (chat, permissions, tools)
│   │   ├── lib/          # Types and useChat hook
│   │   └── styles/       # CSS
│   └── package.json      # Electron app dependencies
│
├── package.json          # SDK wrapper package
└── tsconfig.json         # TypeScript config (strict mode)
```

## Architecture

**CCWrapper** (the library) wraps the Claude Code Agent SDK's `query()` function and normalizes its streaming messages into a simple event-based API:

| Event | Description |
|-------|-------------|
| `session:init` | Session started — provides session ID, model, available tools |
| `stream:chunk` | Incremental text or tool-use deltas |
| `assistant:message` | Complete assistant message with all content blocks |
| `tool:result` | Tool execution result |
| `tool:progress` | Progress updates for long-running tools |
| `permission:request` | Claude wants to use a tool that requires user approval |
| `question:request` | Claude is asking the user a structured question |
| `elicitation:request` | An MCP server needs user input |
| `session:result` | Query completed successfully |
| `session:error` | Query ended with an error |

The **Electron app** connects the wrapper to a React UI via IPC. The main process creates a `CCWrapper` instance, forwards all events to the renderer, and handles IPC messages for user interactions (permission decisions, question answers).

## Prerequisites — Setting Up Claude Code

CCWrapper requires **Claude Code** to be installed and authenticated on your system. Claude Code is the underlying engine that powers this wrapper.

### 1. Install Claude Code

```bash
# Install globally via npm
npm install -g @anthropic-ai/claude-code

# Verify installation
claude --version
```

### 2. Authenticate

Run Claude Code once to authenticate:

```bash
claude
```

This will open a browser window to sign in with your Anthropic account. You need an active **Claude Pro**, **Team**, or **Enterprise** plan, or an Anthropic API key.

**To use an API key instead:**

```bash
export ANTHROPIC_API_KEY=your-api-key-here
claude
```

On Windows (PowerShell):

```powershell
$env:ANTHROPIC_API_KEY = "your-api-key-here"
claude
```

### 3. Verify It Works

```bash
claude -p "Say hello"
```

If you get a response, Claude Code is ready and CCWrapper will work.

### Troubleshooting

- **"command not found: claude"** — Make sure `npm install -g @anthropic-ai/claude-code` completed successfully and your npm global bin is on your PATH.
- **Authentication errors** — Run `claude` again to re-authenticate, or check that your `ANTHROPIC_API_KEY` is set correctly.
- **Node.js version** — Claude Code requires Node.js 18 or later. Check with `node --version`.

For more details, see the [Claude Code documentation](https://docs.anthropic.com/en/docs/claude-code).

## Getting Started

### Install Dependencies

```bash
# Install SDK wrapper dependencies
npm install

# Build the SDK wrapper
npm run build

# Install Electron app dependencies
cd app
npm install
```

### Run the CLI Demo

The quickest way to try the wrapper without Electron:

```bash
npm run demo
```

This starts an interactive CLI that exercises streaming, tool calls, permission prompts, and structured questions.

### Run the Electron App

```bash
cd app
npm run dev
```

This starts Next.js on `localhost:3000` and launches Electron pointing at it.

### Build for Distribution

```bash
cd app

# Build only (Next.js static export + Electron compile)
npm run build

# Package for your platform
npm run pack
```

This produces platform-specific installers in `app/release/`.

## Using the Library

```typescript
import { CCWrapper } from "ccwrapper";

const wrapper = new CCWrapper({
  cwd: process.cwd(),
  streaming: true,
  permissionMode: "default",
});

// Listen for events
wrapper.on("stream:chunk", (chunk) => {
  if (chunk.type === "text") {
    process.stdout.write(chunk.text ?? "");
  }
});

wrapper.on("session:result", (result) => {
  console.log(`Done — ${result.numTurns} turns, $${result.costUsd.toFixed(4)}`);
});

// Handle permission requests from your UI
wrapper.on("permission:request", (request) => {
  // Show UI, then call:
  wrapper.resolvePermission(request.id, { allow: true });
});

// Send a prompt
await wrapper.submitPrompt("Read package.json and tell me the project name");

// Clean up
wrapper.close();
```

### Constructor Options

| Option | Type | Description |
|--------|------|-------------|
| `cwd` | `string` | Working directory for the session |
| `model` | `string` | Model to use (e.g. `"claude-sonnet-4-6"`) |
| `streaming` | `boolean` | Enable streaming text deltas |
| `permissionMode` | `PermissionMode` | Permission mode for tool use |
| `allowedTools` | `string[]` | Tools auto-allowed without prompting |
| `disallowedTools` | `string[]` | Tools removed from model context |
| `mcpServers` | `Record<string, McpServerConfig>` | MCP server configurations |
| `systemPrompt` | `string` | Replace the default system prompt |
| `appendSystemPrompt` | `string` | Append to the default system prompt |
| `maxTurns` | `number` | Maximum turns before stopping |
| `maxBudgetUsd` | `number` | Maximum spend in USD |
| `resume` | `string` | Resume an existing session by ID |
| `continue` | `boolean` | Continue the most recent session |

### Session Management

```typescript
import { listSessions, getSessionInfo, getSessionMessages } from "ccwrapper";

// List recent sessions
const sessions = await listSessions({ limit: 10 });

// Get session details
const info = await getSessionInfo(sessionId);

// Get messages from a session
const messages = await getSessionMessages(sessionId, { limit: 50 });
```

## Platform Support

CCWrapper works on **macOS** and **Windows**. The SDK wrapper is pure Node.js with no platform-specific code. The Electron app uses `electron-builder` with targets for both platforms.

## License

MIT
