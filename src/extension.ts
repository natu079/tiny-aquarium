import * as vscode from "vscode";
import { getAquariumHtml } from "./webviewHtml";

const VIEW_TYPE = "tinyAquarium.panel";
const PANEL_TITLE = "小さな水槽";

let currentPanel: vscode.WebviewPanel | undefined;

function setupPanel(
  context: vscode.ExtensionContext,
  panel: vscode.WebviewPanel
): void {
  const distUri = vscode.Uri.joinPath(context.extensionUri, "dist");
  const mediaUri = vscode.Uri.joinPath(context.extensionUri, "media");

  panel.webview.options = {
    enableScripts: true,
    localResourceRoots: [distUri, mediaUri],
  };
  panel.iconPath = vscode.Uri.joinPath(mediaUri, "icon.png");
  panel.webview.html = getAquariumHtml(panel.webview, context.extensionUri);

  panel.onDidDispose(() => {
    if (currentPanel === panel) currentPanel = undefined;
  });
}

function openAquarium(context: vscode.ExtensionContext): void {
  if (currentPanel) {
    currentPanel.reveal(undefined, false);
    return;
  }

  const distUri = vscode.Uri.joinPath(context.extensionUri, "dist");
  const mediaUri = vscode.Uri.joinPath(context.extensionUri, "media");

  const panel = vscode.window.createWebviewPanel(
    VIEW_TYPE,
    PANEL_TITLE,
    { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [distUri, mediaUri],
    }
  );
  currentPanel = panel;
  setupPanel(context, panel);
}

export function activate(context: vscode.ExtensionContext): void {
  const statusItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusItem.text = "🐠";
  statusItem.tooltip = "小さな水槽を開く (Tiny Aquarium)";
  statusItem.command = "tiny-aquarium.open";
  statusItem.show();

  context.subscriptions.push(
    statusItem,
    vscode.commands.registerCommand("tiny-aquarium.open", () =>
      openAquarium(context)
    ),
    vscode.window.registerWebviewPanelSerializer(VIEW_TYPE, {
      async deserializeWebviewPanel(panel: vscode.WebviewPanel) {
        currentPanel = panel;
        setupPanel(context, panel);
      },
    })
  );
}

export function deactivate(): void {
  currentPanel = undefined;
}
