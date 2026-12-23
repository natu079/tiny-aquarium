import { randomBytes } from "node:crypto";
import * as vscode from "vscode";

export function getAquariumHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri
): string {
  const distUri = vscode.Uri.joinPath(extensionUri, "dist");
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(distUri, "webview.js")
  );
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(distUri, "webview.css")
  );
  const nonce = randomBytes(16).toString("base64");
  const cspSource = webview.cspSource;

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource} data:; style-src ${cspSource}; font-src ${cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${styleUri}">
  <title>小さな水槽</title>
</head>
<body>
  <main id="aquarium" class="aquarium">
    <canvas id="tank" aria-label="小さな水槽"></canvas>
    <div id="hint" class="hint" aria-hidden="true">水面をクリックすると餌をあげられます</div>
    <div class="controls" role="toolbar" aria-label="水槽の操作">
      <button id="feed" class="pill" type="button" title="餌をあげる">🍚 餌をあげる</button>
      <button id="add-fish" class="pill" type="button" title="魚を増やす">🐟 魚を増やす</button>
    </div>
  </main>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
