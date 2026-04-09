import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import { CCWrapper } from "ccwrapper";

let mainWindow: BrowserWindow | null = null;
let wrapper: CCWrapper | null = null;

const isDev = !app.isPackaged;
const cwd = process.cwd();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 600,
    minHeight: 400,
    title: "CCWrapper",
    backgroundColor: "#0a0a0a",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL("http://localhost:3000");
  } else {
    // Production: load the exported Next.js static site
    mainWindow.loadFile(path.join(__dirname, "../renderer/out/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function send(channel: string, ...args: any[]) {
  mainWindow?.webContents.send(channel, ...args);
}

// ---------------------------------------------------------------------------
// CCWrapper lifecycle
// ---------------------------------------------------------------------------

function createWrapper() {
  wrapper = new CCWrapper({
    cwd,
    streaming: true,
    permissionMode: "default",
  });

  // Forward all wrapper events to the renderer
  wrapper.on("session:init", (info) => send("cc:session-init", info));
  wrapper.on("session:result", (result) => {
    send("cc:session-result", result);
  });
  wrapper.on("session:error", (error) => send("cc:session-error", error));
  wrapper.on("stream:chunk", (chunk) => send("cc:stream-chunk", chunk));
  wrapper.on("assistant:message", (msg) => send("cc:assistant-message", msg));
  wrapper.on("tool:result", (result) => send("cc:tool-result", result));
  wrapper.on("tool:progress", (progress) => send("cc:tool-progress", progress));

  wrapper.on("permission:request", (request) => {
    send("cc:permission-request", request);
  });

  wrapper.on("question:request", (request) => {
    send("cc:question-request", request);
  });
}

// ---------------------------------------------------------------------------
// IPC handlers
// ---------------------------------------------------------------------------

ipcMain.on("cc:submit", async (_event, text: string) => {
  if (!wrapper) createWrapper();
  try {
    send("cc:processing", true);
    await wrapper!.submitPrompt(text);
  } catch (err: any) {
    send("cc:session-error", {
      message: err.message ?? "Unknown error",
      costUsd: 0,
      durationMs: 0,
      sessionId: "",
    });
  } finally {
    send("cc:processing", false);
  }
});

ipcMain.on("cc:interrupt", async () => {
  await wrapper?.interrupt();
});

ipcMain.on(
  "cc:resolve-permission",
  (_event, id: string, allow: boolean) => {
    wrapper?.resolvePermission(id, { allow });
  }
);

ipcMain.on(
  "cc:resolve-question",
  (_event, id: string, answer: string) => {
    wrapper?.resolveQuestion(id, { answer });
  }
);

ipcMain.handle("cc:get-cwd", () => cwd);

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  wrapper?.close();
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
