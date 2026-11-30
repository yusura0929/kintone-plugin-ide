export const CSS = `
.kpi-root{position:fixed;inset:0;z-index:2147483000;display:grid;grid-template-rows:44px 1fr var(--kpi-term,200px) 24px;
  grid-template-columns:var(--kpi-side,250px) 4px 1fr;background:#121212;color:#ddd;color-scheme:dark;
  font:13px/1.5 system-ui,-apple-system,"Segoe UI","Hiragino Sans",Meiryo,sans-serif}
.kpi-bar{grid-column:1/-1;display:flex;align-items:center;gap:6px;padding:0 10px;border-bottom:1px solid #2a2a2a;background:#181818}
.kpi-title{font-weight:600;margin-right:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi-title small{color:#888;font-weight:400;margin-left:8px}
.kpi-root button{all:unset;box-sizing:border-box;cursor:pointer}
.kpi-root button:focus-visible{outline:2px solid #63b3ed;outline-offset:1px}
.kpi-root .kpi-btn{background:#2a2a2a;color:#ddd;border:1px solid #3a3a3a;border-radius:6px;padding:5px 12px;cursor:pointer;font:inherit;white-space:nowrap}
.kpi-root .kpi-btn:hover{background:#333}.kpi-root .kpi-btn:disabled{opacity:.5;cursor:default}
.kpi-root .kpi-btn.primary{background:#2b6cb0;border-color:#2b6cb0;color:#fff}.kpi-root .kpi-btn.primary:hover{background:#3182ce}
.kpi-side{grid-row:2/4;overflow:hidden;border-right:1px solid #2a2a2a;display:flex;flex-direction:column;background:#161616}
.kpi-side-head{display:flex;align-items:center;gap:2px;padding:6px 10px;color:#999;font-size:11px;letter-spacing:.05em}
.kpi-side-head span{margin-right:auto}
.kpi-root .kpi-side-head button{background:none;border:0;color:#aaa;cursor:pointer;font-size:14px;line-height:1;padding:2px 4px;border-radius:4px}
.kpi-root .kpi-side-head button:hover{background:#2a2a2a;color:#fff}
.kpi-tree{flex:1;min-height:0}
.kpi-split{grid-row:2/4;cursor:col-resize;background:transparent}.kpi-split:hover,.kpi-split.on{background:#2b6cb0}
.kpi-editor{position:relative;min-width:0;min-height:0}
.kpi-editor.drop{outline:2px dashed #2b6cb0;outline-offset:-6px}
.kpi-empty{position:absolute;inset:0;display:grid;place-items:center;color:#777;text-align:center}
.kpi-readonly{position:absolute;right:16px;top:6px;z-index:5;font-size:11px;color:#bbb;background:#333c;padding:2px 8px;border-radius:4px;pointer-events:none}
.kpi-term-wrap{grid-column:3;min-height:0;display:flex;flex-direction:column;border-top:1px solid #2a2a2a;background:#0e0e0e}
.kpi-term-split{height:4px;cursor:row-resize;margin-top:-2px}.kpi-term-split:hover,.kpi-term-split.on{background:#2b6cb0}
.kpi-term{flex:1;min-height:0;padding:2px 0 0 8px}
.kpi-term .xterm{height:100%}
.kpi-status{grid-column:1/-1;display:flex;align-items:center;gap:14px;padding:0 10px;font-size:11px;color:#aaa;background:#1b3a5c;white-space:nowrap;overflow:hidden}
.kpi-status b{color:#fff;font-weight:600}.kpi-status .sp{margin-left:auto}
.kpi-root .kpi-status button{background:none;border:0;color:inherit;font:inherit;cursor:pointer;padding:0 4px;border-radius:3px}
.kpi-root .kpi-status button:hover{background:#ffffff22;color:#fff}
.kpi-menu{position:fixed;z-index:10;background:#1f1f1f;border:1px solid #3a3a3a;border-radius:8px;padding:4px;min-width:180px;box-shadow:0 8px 24px #0008}
.kpi-root .kpi-menu button{display:block;width:100%;text-align:left;background:none;border:0;color:#ddd;padding:6px 10px;border-radius:5px;cursor:pointer;font:13px system-ui,sans-serif}
.kpi-root .kpi-menu button:hover{background:#2b6cb0;color:#fff}
.kpi-root .kpi-menu button:disabled{opacity:.4;cursor:default;background:none}
.kpi-menu hr{border:0;border-top:1px solid #333;margin:4px 2px}
`;
export const TREE_CSS = `:host{--trees-font-size-override:13px;color-scheme:dark;background:#161616}`;
export const DIALOG_CSS = `
.kpi-dialog{position:absolute;left:50%;top:56px;transform:translateX(-50%);z-index:20;width:min(520px,calc(100% - 40px));background:#1f1f1f;border:1px solid #3a3a3a;border-radius:10px;padding:12px;box-shadow:0 12px 40px #000a}
.kpi-dialog-title{font-weight:600;margin-bottom:6px}
.kpi-dialog-msg{color:#bbb;white-space:pre-wrap;max-height:240px;overflow:auto;margin-bottom:8px;font-size:12px}
.kpi-root .kpi-input{all:unset;box-sizing:border-box;display:block;width:100%;background:#121212;border:1px solid #2b6cb0;border-radius:6px;padding:6px 8px;font:13px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#eee}
.kpi-dialog-err{color:#fc8181;font-size:12px;min-height:16px;margin-top:4px}
.kpi-dialog-btns{display:flex;gap:6px;align-items:center;margin-top:6px}
.kpi-dialog-hint{margin-right:auto;color:#777;font-size:11px}
.kpi-root .kpi-btn.danger{background:#c53030;border-color:#c53030;color:#fff}
.kpi-preview{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#aaa;background:#151515;overflow:auto;padding:20px}
.kpi-preview img{max-width:90%;max-height:70%;image-rendering:auto;background:repeating-conic-gradient(#2a2a2a 0 25%,#1e1e1e 0 50%) 0 0/16px 16px;border:1px solid #333}
`;
