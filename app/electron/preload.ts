import { contextBridge, ipcRenderer } from "electron";

/**
 * Secure bridge between Electron main process and the Next.js renderer.
 * Exposes a typed `ccWrapper` API on window without leaking Node/Electron internals.
 */

export interface CCBridgeAPI {
  /** Send a prompt to Claude Code. */
  submitPrompt: (text: string) => void;
  /** Interrupt the current query. */
  interrupt: () => void;
  /** Resolve a permission request. */
  resolvePermission: (id: string, allow: boolean) => void;
  /** Resolve an AskUserQuestion request. */
  resolveQuestion: (id: string, answer: string) => void;
  /** Subscribe to events from the main process. Returns unsubscribe fn. */
  on: (channel: string, callback: (...args: any[]) => void) => () => void;
  /** Get the current working directory. */
  getCwd: () => Promise<string>;
}

const api: CCBridgeAPI = {
  submitPrompt: (text: string) => {
    ipcRenderer.send("cc:submit", text);
  },

  interrupt: () => {
    ipcRenderer.send("cc:interrupt");
  },

  resolvePermission: (id: string, allow: boolean) => {
    ipcRenderer.send("cc:resolve-permission", id, allow);
  },

  resolveQuestion: (id: string, answer: string) => {
    ipcRenderer.send("cc:resolve-question", id, answer);
  },

  on: (channel: string, callback: (...args: any[]) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, ...args: any[]) =>
      callback(...args);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },

  getCwd: () => ipcRenderer.invoke("cc:get-cwd"),
};

contextBridge.exposeInMainWorld("ccWrapper", api);
