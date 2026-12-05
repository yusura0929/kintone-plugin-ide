// Styles (VS Code "Dark Modern" colors). Everything is under .wik-root so the host page is not affected.
export const CSS = `
.wik-root{--wik-bg:#1f1f1f;--wik-side:#181818;--wik-border:#2b2b2b;--wik-fg:#cccccc;--wik-muted:#9d9d9d;--wik-accent:#0078d4;
  --wik-hover:#2a2d2e;--wik-sel:#04395e;--wik-sel-inactive:#37373d;--wik-modified:#e2c08d;--wik-added:#73c991;--wik-ignored:#8c8c8c;--wik-error:#f85149;
  --wik-widget:#252526;--wik-input:#313131;--wik-button:#313131;
  position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:var(--wik-bg);color:var(--wik-fg);color-scheme:dark;
  font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","Hiragino Sans","Meiryo",system-ui,sans-serif;text-align:left}
.wik-root.wik-inline{position:relative;inset:auto;z-index:auto;height:100%}
.wik-root *,.wik-root *::before,.wik-root *::after{box-sizing:border-box}
.wik-root button{font:inherit;color:inherit;margin:0}
.wik-bar{flex:0 0 35px;display:flex;align-items:center;gap:6px;padding:0 8px;background:var(--wik-side);border-bottom:1px solid var(--wik-border);user-select:none}
.wik-title{margin-right:auto;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wik-title small{font-weight:400;color:var(--wik-muted);margin-left:8px}
.wik-btn{all:unset;box-sizing:border-box;cursor:pointer;padding:3px 10px;border-radius:4px;border:1px solid var(--wik-border);background:var(--wik-button);color:var(--wik-fg);white-space:nowrap;font-size:12px}
.wik-btn:hover{filter:brightness(1.15)}.wik-btn:disabled{opacity:.5;cursor:default}
.wik-btn.primary{background:var(--wik-accent);border-color:var(--wik-accent);color:#fff}.wik-btn.primary:hover{background:#026ec1}
.wik-btn.danger{background:#c72e2e;border-color:#c72e2e;color:#fff}
.wik-btn:focus-visible{outline:1px solid var(--wik-accent);outline-offset:1px}
.wik-dock{flex:1;min-height:0;position:relative}
.wik-status{flex:0 0 22px;display:flex;align-items:center;gap:2px;padding:0 6px;background:var(--wik-side);border-top:1px solid var(--wik-border);font-size:12px;color:var(--wik-muted);white-space:nowrap;overflow:hidden;user-select:none}
.wik-status>*{padding:0 6px;border-radius:3px;line-height:20px}
.wik-status button{all:unset;cursor:pointer;padding:0 6px;border-radius:3px}.wik-status button:hover{background:var(--wik-hover);color:var(--wik-fg)}
.wik-status .sp{margin-left:auto;padding:0}
.wik-status b{color:var(--wik-fg);font-weight:600}

/* explorer */
.wik-explorer{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--wik-side)}
.wik-explorer-head{flex:0 0 30px;display:flex;align-items:center;padding:0 4px 0 12px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--wik-muted)}
.wik-explorer-head span{margin-right:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wik-icon-btn{all:unset;cursor:pointer;width:22px;height:22px;display:grid;place-items:center;border-radius:5px;color:var(--wik-fg);opacity:.85}
.wik-icon-btn:hover{background:var(--wik-hover);opacity:1}
.wik-icon-btn svg{width:16px;height:16px;fill:currentColor}
.wik-tree{position:relative;flex:1;min-height:0;overflow:auto;outline:none;user-select:none}
.wik-tree-spacer{width:1px}
.wik-row{position:absolute;top:0;left:0;right:0;height:22px;display:flex;align-items:center;gap:4px;padding-left:calc(8px + var(--depth) * 8px);padding-right:8px;cursor:pointer;white-space:nowrap;border:1px solid transparent;
  background-image:repeating-linear-gradient(to right,transparent 0 calc(16px + 0px),transparent 0);}
.wik-row:hover{background-color:var(--wik-hover)}
.wik-row.selected{background-color:var(--wik-sel-inactive)}
.wik-tree:focus .wik-row.selected{background-color:var(--wik-sel);border-color:var(--wik-accent)}
.wik-row.drop,.wik-tree.drop-root{background-color:var(--wik-sel-inactive)}
.wik-twistie{flex:0 0 16px;height:16px;display:grid;place-items:center}
.wik-twistie::before{content:"";width:6px;height:6px;border-right:1.5px solid var(--wik-fg);border-bottom:1.5px solid var(--wik-fg);transform:rotate(-45deg);margin-left:-2px;opacity:.8}
.wik-row.open>.wik-twistie::before{transform:rotate(45deg);margin:-3px 0 0}
.wik-twistie.none::before{display:none}
.wik-icon{flex:0 0 16px;width:16px;height:16px}
.wik-name{overflow:hidden;text-overflow:ellipsis;flex:1}
.wik-badge{font-size:11px;font-weight:600;min-width:12px;text-align:center}
.wik-row.modified .wik-name,.wik-row.modified .wik-badge{color:var(--wik-modified)}
.wik-row.added .wik-name,.wik-row.added .wik-badge{color:var(--wik-added)}
.wik-row.ignored .wik-name{color:var(--wik-ignored)}
.wik-row.readonly .wik-name{opacity:.8}
.wik-edit{flex:1;position:relative;min-width:0}
.wik-input{all:unset;box-sizing:border-box;width:100%;height:20px;padding:0 4px;background:var(--wik-input);color:var(--wik-fg);border:1px solid var(--wik-accent);font:inherit}
.wik-edit.invalid .wik-input{border-color:var(--wik-error)}
.wik-edit-msg{display:none;position:absolute;left:0;right:0;top:20px;z-index:5;padding:4px 6px;background:#5a1d1d;border:1px solid var(--wik-error);color:#fff;font-size:12px;white-space:normal}
.wik-edit.invalid .wik-edit-msg{display:block}

/* editor panels */
.wik-editor{position:relative;width:100%;height:100%}
.wik-root .dv-content-container,.wik-root .dv-watermark-container{position:relative}
.wik-empty{position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:var(--wik-muted);background:var(--wik-bg)}
.wik-empty small{display:block;margin-top:6px;font-size:12px}
.wik-badge-ro{position:absolute;right:18px;top:4px;z-index:5;font-size:11px;color:var(--wik-muted);background:var(--wik-widget);padding:1px 8px;border-radius:4px;pointer-events:none}
.wik-preview{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--wik-muted);overflow:auto;padding:20px}
.wik-preview img{max-width:90%;max-height:75%;background:repeating-conic-gradient(#2a2a2a 0 25%,#1e1e1e 0 50%) 0 0/16px 16px;border:1px solid #333}
.wik-tab{display:flex;align-items:center;gap:6px;padding:0 4px 0 10px;height:100%;font-size:13px}
.wik-tab img{width:16px;height:16px}
.wik-tab .wik-tab-name{white-space:nowrap}
.wik-tab.preview .wik-tab-name{font-style:italic}
.wik-tab .wik-tab-dir{color:var(--wik-muted);font-size:12px}
.wik-tab .wik-tab-close{all:unset;width:20px;height:20px;display:grid;place-items:center;border-radius:4px;opacity:0;cursor:pointer}
.wik-tab .wik-tab-close::before{content:"×";font-size:16px;line-height:1}
.wik-tab.dirty .wik-tab-close::before{content:"●";font-size:10px}
.wik-tab.dirty .wik-tab-close,.dv-active-tab .wik-tab .wik-tab-close,.wik-tab:hover .wik-tab-close{opacity:1}
.wik-tab .wik-tab-close:hover{background:var(--wik-hover)}
.wik-tab.dirty:hover .wik-tab-close::before{content:"×";font-size:16px}
.wik-term{position:absolute;inset:0;padding:4px 0 0 10px;background:var(--wik-bg)}
.wik-term .xterm{height:100%}

/* views: forms in a tab (h(...) + these classes) */
.wik-view{position:relative;width:100%;height:100%;overflow:auto;background:var(--wik-bg);color:var(--wik-fg)}
.wik-search{display:flex;flex-direction:column;gap:6px;padding:10px 12px;height:100%;box-sizing:border-box;min-width:0}
.wik-search-row{display:flex;gap:4px;align-items:center}
.wik-search-input{height:26px;border-color:var(--wik-border);flex:1;min-width:0}
.wik-search-input:focus{border-color:var(--wik-accent)}
.wik-search-toggle{all:unset;cursor:pointer;min-width:24px;height:22px;padding:0 3px;text-align:center;border-radius:4px;font-size:12px;color:var(--wik-muted);border:1px solid transparent;box-sizing:border-box;font-family:monospace}
.wik-search-toggle.on{color:var(--wik-fg);border-color:var(--wik-accent);background:var(--wik-sel-inactive)}
.wik-search-summary{color:var(--wik-muted);font-size:12px;padding:2px 0}
.wik-search-results{flex:1;overflow:auto;min-height:0;font-size:13px}
.wik-search-file{display:flex;gap:6px;align-items:center;cursor:pointer;padding:3px 2px;white-space:nowrap}
.wik-search-file:hover,.wik-search-line:hover{background:var(--wik-hover)}
.wik-search-file .dir{color:var(--wik-muted);font-size:12px;overflow:hidden;text-overflow:ellipsis}
.wik-search-file .count{margin-left:auto;background:var(--wik-button);border-radius:9px;padding:0 7px;font-size:11px}
.wik-search-line{display:flex;gap:8px;cursor:pointer;padding:2px 2px 2px 24px;white-space:nowrap;overflow:hidden}
.wik-search-line .ln{color:var(--wik-muted);min-width:28px;text-align:right;font-size:12px}
.wik-search-line .txt{overflow:hidden;text-overflow:ellipsis;font-family:var(--wik-mono,monospace);font-size:12px}
.wik-problem .sev{min-width:14px;text-align:center}
.wik-problem.error .sev{color:#f14c4c}.wik-problem.warning .sev{color:#cca700}
.wik-problem .txt{flex:1;font-family:inherit;font-size:12.5px}
.wik-change .badge{min-width:14px;text-align:center;font-size:12px;font-weight:600}
.wik-change .badge.added{color:#73c991}.wik-change .badge.modified{color:#e2c08d}.wik-change .badge.deleted{color:#f14c4c;}
.wik-change.deleted .name{text-decoration:line-through;opacity:.75}
.wik-change .wik-search-toggle{margin-left:auto;visibility:hidden}.wik-change:hover .wik-search-toggle{visibility:visible}
.wik-search-line mark{background:rgba(234,92,0,.33);color:inherit;border:1px solid rgba(234,92,0,.6);border-radius:2px}
.wik-form{max-width:860px;padding:20px 28px 60px}
.wik-form h2{font-size:20px;font-weight:600;margin:0 0 4px}
.wik-form h3{font-size:13px;font-weight:600;margin:26px 0 8px;padding-bottom:4px;border-bottom:1px solid var(--wik-border);text-transform:uppercase;letter-spacing:.04em;color:var(--wik-muted)}
.wik-form .desc{color:var(--wik-muted);font-size:12px;margin:2px 0 10px}
.wik-field{display:grid;grid-template-columns:180px 1fr;gap:4px 14px;align-items:start;margin:10px 0}
.wik-field>label{padding-top:5px;font-weight:600;font-size:12px}
.wik-field>label small{display:block;font-weight:400;color:var(--wik-muted)}
.wik-form input[type=text],.wik-form input[type=number],.wik-form input[type=search],.wik-form input:not([type]),.wik-form select,.wik-form textarea{
  box-sizing:border-box;width:100%;max-width:520px;height:28px;padding:3px 8px;background:var(--wik-input);color:var(--wik-fg);border:1px solid var(--wik-border);border-radius:4px;font:inherit}
.wik-form textarea{height:auto;min-height:60px;resize:vertical}
.wik-form input:focus,.wik-form select:focus,.wik-form textarea:focus{outline:1px solid var(--wik-accent);border-color:var(--wik-accent)}
.wik-form input[type=checkbox],.wik-form input[type=radio]{accent-color:var(--wik-accent)}
.wik-form .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.wik-form .err{color:var(--wik-error);font-size:12px}
.wik-form table{border-collapse:collapse;width:100%}
.wik-form td,.wik-form th{border-bottom:1px solid var(--wik-border);padding:4px 6px;text-align:left;font-size:12px;vertical-align:middle}
.wik-form th{color:var(--wik-muted);font-weight:600}
.wik-form td input,.wik-form td select{max-width:none}
.wik-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
.wik-card{border:1px solid var(--wik-border);border-radius:8px;padding:12px;cursor:pointer;background:var(--wik-side)}
.wik-card:hover{border-color:var(--wik-muted)}
.wik-card.on{border-color:var(--wik-accent);outline:1px solid var(--wik-accent)}
.wik-card b{display:block;margin-bottom:4px}
.wik-card small{color:var(--wik-muted)}

/* menus, dialogs, quick open */
.wik-menu{position:fixed;z-index:30;min-width:200px;padding:4px;background:var(--wik-widget);border:1px solid var(--wik-border);color:var(--wik-fg);border-radius:6px;box-shadow:0 4px 16px #0009;font-size:13px}
.wik-menu button{all:unset;box-sizing:border-box;display:flex;width:100%;padding:3px 24px 3px 10px;border-radius:4px;cursor:pointer;line-height:20px;gap:20px}
.wik-menu button span:last-child{margin-left:auto;color:var(--wik-muted)}
.wik-menu button:hover,.wik-menu button:focus{background:var(--wik-accent);color:#fff}
.wik-menu button:hover span:last-child,.wik-menu button:focus span:last-child{color:#fff}
.wik-menu button:disabled{opacity:.4;cursor:default;background:none}
.wik-menu hr{border:0;border-top:1px solid var(--wik-border);margin:4px 0}
.wik-dialog{position:absolute;left:50%;top:44px;transform:translateX(-50%);z-index:40;width:min(480px,calc(100% - 40px));background:var(--wik-widget);border:1px solid var(--wik-border);border-radius:8px;padding:14px;box-shadow:0 8px 32px #000a}
.wik-dialog-title{font-weight:600;margin-bottom:6px}
.wik-dialog-msg{color:var(--wik-muted);white-space:pre-wrap;max-height:260px;overflow:auto;margin-bottom:10px;font-size:12px}
.wik-dialog .wik-input{height:26px;margin-bottom:6px}
.wik-dialog-btns{display:flex;gap:6px;justify-content:flex-end}
.wik-quick{position:absolute;left:50%;top:6px;transform:translateX(-50%);z-index:40;width:min(600px,calc(100% - 40px));background:var(--wik-widget);border:1px solid var(--wik-border);border-radius:8px;padding:6px;box-shadow:0 8px 32px #000a}
.wik-quick .wik-input{height:26px}
.wik-quick-list{max-height:360px;overflow:auto;margin-top:4px}
.wik-quick-item{display:flex;align-items:center;gap:6px;padding:2px 8px;border-radius:4px;cursor:pointer;white-space:nowrap;line-height:22px}
.wik-quick-item img{width:16px;height:16px}
.wik-quick-item small{color:var(--wik-muted);overflow:hidden;text-overflow:ellipsis}
.wik-quick-item b{color:var(--wik-accent);font-weight:600}
.wik-quick-item.on{background:var(--wik-sel);outline:1px solid var(--wik-accent)}
.wik-quick-item:hover{background:var(--wik-hover)}
.wik-quick-empty{padding:6px 8px;color:var(--wik-muted)}

/* dockview, VS Code look */
.wik-root .dv-dockview{--dv-background-color:var(--wik-side);--dv-group-view-background-color:var(--wik-bg);--dv-tabs-and-actions-container-background-color:var(--wik-side);
  --dv-activegroup-visiblepanel-tab-background-color:var(--wik-bg);--dv-activegroup-hiddenpanel-tab-background-color:var(--wik-side);
  --dv-inactivegroup-visiblepanel-tab-background-color:var(--wik-bg);--dv-inactivegroup-hiddenpanel-tab-background-color:var(--wik-side);
  --dv-activegroup-visiblepanel-tab-color:var(--wik-fg);--dv-activegroup-hiddenpanel-tab-color:var(--wik-muted);--dv-inactivegroup-visiblepanel-tab-color:var(--wik-fg);--dv-inactivegroup-hiddenpanel-tab-color:var(--wik-muted);
  --dv-separator-border:var(--wik-border);--dv-paneview-header-border-color:var(--wik-border);--dv-tabs-and-actions-container-height:35px;--dv-tabs-and-actions-container-font-size:13px;
  --dv-tab-divider-color:var(--wik-border);--dv-drag-over-background-color:#53595d80;--dv-sash-color:transparent;--dv-active-sash-color:var(--wik-accent)}
.wik-root .dv-tab{padding:0!important}
.wik-root .dv-tabs-and-actions-container{border-bottom:1px solid var(--wik-border)}
.wik-root .dv-groupview.dv-active-group .dv-tab.dv-active-tab{box-shadow:inset 0 1px 0 var(--wik-accent)}
`;
