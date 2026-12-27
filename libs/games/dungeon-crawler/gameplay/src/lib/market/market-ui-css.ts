export const marketUiCss = `
.market-ui {
  --paper:#f5e1b5; --cream:#fff0c8; --amber:#f5c379; --muted:#c9b797;
  --ink:#2c242a; --night:#231e25; --brown:#40303a; --line:#825b54;
  position:absolute; inset:0; z-index:2; isolation:isolate; color:var(--cream);
  font:500 14px/1.35 "Trebuchet MS",system-ui,sans-serif; pointer-events:none; user-select:none;
  padding: max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right))
    max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
}
.market-ui * { box-sizing:border-box; }
.market-ui [hidden] { display:none !important; }
.market-ui button { pointer-events:auto; touch-action:none; cursor:pointer; font:inherit; }
.market-panel button { touch-action:pan-y; }
.market-ui:focus { outline:none; }
.market-ui:has(.market-title:not([hidden])) > :not(.market-overlay) { visibility:hidden; }
.market-ui button:focus-visible { outline:3px solid #fff5bb; outline-offset:3px; }
.market-top {
  display:grid; grid-template-columns:auto minmax(0,1fr) auto; grid-template-areas:"vitals center tools";
  align-items:start; gap:8px;
}
.market-vitals { grid-area:vitals; }
.market-center { grid-area:center; display:flex; flex-direction:column; align-items:center; gap:5px; min-width:0; }
.market-tools { grid-area:tools; display:flex; gap:6px; flex-shrink:0; }
.market-vitals,.market-tool,.market-use,.market-keys,.market-toast,.market-tutorial-card {
  color:var(--cream); background:#271d29f2; border:1px solid #bc796c; border-radius:8px;
  box-shadow:0 3px 0 #472d34, inset 0 0 0 2px #50313f;
}
.market-vitals { padding:7px 12px 9px; display:grid; }
.market-hearts { font:700 25px/1.1 Georgia,serif; letter-spacing:2px; color:#ff8284; white-space:nowrap; }
.market-tea { color:#bfe3b8; font-size:12px; }
.market-heading { text-align:center; text-shadow:0 2px 2px #17131d,0 1px 5px #15111a; padding-top:2px; min-width:0; }
.market-heading strong { display:block; font:700 19px/1.1 Georgia,serif; }
.market-heading small { font-size:11px; color:#ffebbe; }
.market-tool { min-width:48px; min-height:48px; padding:4px 10px; }
.market-tool kbd { display:block; color:#f1c587; font-size:11px; }
/* Keep objectives and status toasts directly under the heading inside the center column so they never overlap. */
.market-objectives {
  align-self:center; text-align:center;
  max-width:min(100%,34rem); display:grid; justify-items:center; gap:4px;
}
.market-objective,.market-vault-offer,.market-vault-status {
  text-wrap:balance; background:#24202ce6; color:#ffe7ab;
  border:1px solid #9c7158; padding:4px 12px; border-radius:100px; font-size:12px;
}
.market-ui .market-vault-offer { min-height:44px; font-size:12px; background:#4d353def; border-color:#e4b475; }
.market-ui .market-vault-offer:hover { background:#644650; }
.market-arrow { position:absolute; transform:translate(-50%,-50%); color:#ffda8d; font-size:26px;
  text-shadow:0 2px #412e32, 0 0 6px #241c22; line-height:1; }
.market-use { position:absolute; bottom:54px; left:50%; transform:translateX(-50%); min-width:180px; min-height:48px;
  display:inline-flex; align-items:center; justify-content:center; gap:8px;
  padding:5px 13px; font-weight:700 !important; }
.market-use-action {
  padding:1px 6px; border-radius:4px; background:#513746; border:1px solid #bc796c;
  color:#f6cb8c; font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase;
}
.market-use kbd { color:#e4b475; }
.market-keys { position:absolute; bottom:13px; left:50%; transform:translateX(-50%); padding:4px 12px;
  font-size:11px; color:var(--muted); white-space:nowrap; }
.market-center:has(.market-toast:not([hidden])) .market-objectives { display:none; }
.market-toast { align-self:center; min-width:120px; max-width:min(100%,34rem);
  padding:5px 12px; color:#ffdc91; text-align:center; font-size:12px; }
/* Contextual tutorial callout sits above gameplay controls without stealing canvas clicks. */
.market-tutorial { position:absolute; inset:0; z-index:4; pointer-events:none; }
.market-tutorial-card {
  position:absolute; width:min(260px,calc(100% - 20px)); padding:9px 11px;
  display:grid; gap:6px; border-color:#e4b475; pointer-events:none;
}
.market-tutorial-meta { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
.market-tutorial-meta strong { color:var(--amber); font:700 14px/1.15 Georgia,serif; }
.market-tutorial-count { color:var(--muted); font-size:11px; }
.market-tutorial-text { margin:0; font-size:12px; color:var(--cream); line-height:1.3; }
.market-tutorial-buttons { display:flex; gap:6px; justify-content:flex-end; flex-wrap:wrap; }
.market-tutorial-next,.market-tutorial-skip {
  pointer-events:auto; touch-action:none; min-height:36px; padding:4px 10px;
  border-radius:6px; border:1px solid #a47767; font-size:12px !important; color:var(--cream); background:#483241;
}
.market-touch .market-tutorial-next,.market-touch .market-tutorial-skip { min-height:44px; }
.market-tutorial-next { background:#734a59; border-color:#f0c27d; font-weight:700 !important; }
.market-tutorial-next:hover,.market-tutorial-skip:hover { background:#855666; }
.market-tutorial-arrow {
  position:absolute; transform:translate(-50%,-50%); color:#ffda8d; font-size:18px; line-height:1;
  text-shadow:0 2px #2c202c, 0 0 6px #18131d; pointer-events:none;
  animation:market-tutorial-bob 1s ease-in-out infinite alternate;
}
.market-tutorial-still .market-tutorial-arrow { animation:none; }
@keyframes market-tutorial-bob {
  from { transform:translate(-50%,-62%); }
  to { transform:translate(-50%,-38%); }
}
.market-controls { display:none; }
.market-touch .market-controls { display:flex; justify-content:space-between; align-items:end;
  position:absolute; inset:0 max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom))
  max(12px,env(safe-area-inset-left)); }
.market-touch:before { content:""; position:absolute; inset:auto 0 0; height:var(--market-control-height,0); z-index:-1;
  background:linear-gradient(180deg,#30253a,#241c2a); box-shadow:inset 0 2px #6b4850; }
.market-touch .market-stick,.market-touch .market-actions { position:relative; }
.market-touch .market-use { bottom:125px; }
.market-touch .market-keys,.market-touch kbd { display:none; }
.market-stick { pointer-events:auto; touch-action:none; position:relative; width:clamp(99px,33vw,190px); height:111px; }
.market-stick-base,.market-stick-thumb { position:absolute; border-radius:50%; pointer-events:none;
  left:48px; top:56px; transform:translate(-50%,-50%); }
.market-stick-base { width:82px; height:82px; background:#38283db8; border:2px solid #ddaf81;
  box-shadow:inset 0 0 0 5px #291f2db3; }
.market-stick-thumb { width:32px; height:32px; background:#e9bd7a; border:2px solid #fff0bc;
  box-shadow:0 3px #59404b; }
.market-actions { display:grid; grid-template-columns:repeat(2,54px); grid-auto-rows:50px; gap:7px; }
.market-action { border-radius:50%; border:1px solid #daaa78; color:#fff0c9; min-height:48px;
  box-shadow:0 3px 0 #281c29,inset 0 0 0 2px #4e3746; background:#44313edb; font-size:12px !important; }
.market-action[data-action="attack"] { background:#824852ed; border-color:#fed37f; }
.market-action[data-action="tea"] { color:#d5f1c4; }
.market-action[aria-disabled="true"] { opacity:.58; }
.market-action[data-action="dodge"] { background:conic-gradient(#765751 var(--dodge,100%),#322538 0); }
.market-overlay { position:absolute; inset:0; pointer-events:auto; display:grid; place-items:center;
  background:#1b1721b6; padding:max(14px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right))
  max(14px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left)); }
.market-panel { background:var(--night); color:var(--cream); border:2px solid #c28b6b; border-radius:16px;
  padding:clamp(18px,4vw,36px); width:min(100%,520px); max-height:100%; overflow:auto; overscroll-behavior:contain;
  box-shadow:0 12px 36px #16121cce,inset 0 0 0 5px #513746; touch-action:pan-y; }
.market-panel h1,.market-panel h2 { font-family:Georgia,serif; color:var(--amber); margin:0 0 10px; line-height:1.04; }
.market-panel h1 { font-size:clamp(34px,7vw,58px); letter-spacing:-.04em; }
.market-panel h2 { font-size:clamp(24px,5vw,36px); }
.market-title .market-panel { padding-top:clamp(118px,25vh,220px); background:
  linear-gradient(180deg,transparent 10%,#231e25b0 28%,#231e25 53%),
  url("assets/games/images/dungeon-crawler-banner.webp") center top / 100% auto no-repeat, var(--night); }
.market-panel p { margin:0 0 14px; white-space:pre-line; }
.market-panel small { display:block; color:#e0cba6; font-size:12px; }
.market-panel .market-panel-tag { color:#e0ab85; letter-spacing:.13em; text-transform:uppercase; font-weight:700; margin-bottom:11px; }
.market-choice,.market-setting { width:100%; min-height:48px; display:block; text-align:left; color:var(--cream);
  background:#513746; border:1px solid #a47767; border-radius:7px; padding:8px 13px; margin-top:7px; }
.market-choice:hover,.market-setting:hover,.market-use:hover { background:#704756; }
.market-choice:first-child { border-color:#dfb277; }
.market-setting { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.market-setting span { color:#f6cb8c; }
.market-difficulty { min-width:0; border:1px solid #a47767; border-radius:7px; padding:6px 10px 10px; margin:0 0 12px; }
.market-difficulty legend { color:var(--amber); padding:0 4px; }
.market-difficulty-buttons { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:5px; margin-bottom:8px; }
.market-difficulty-buttons .market-setting { justify-content:center; padding:4px; margin:0; }
.market-difficulty-buttons .market-setting[aria-pressed="true"] { background:#f6cb8c; color:#342534; border-color:#fff1cf; }
.market-map-plate,.market-map-local { background:#bdc79b; border:2px solid #86564d;
  position:relative; border-radius:8px; overflow:hidden; }
.market-map-plate svg { display:block; position:absolute; inset:0; width:100%; height:100%; }
.market-map-detail { margin-bottom:10px; }
.market-map-detail summary { cursor:pointer; padding:8px 0; color:var(--amber); }
.market-map-local { background:#786050; }
.market-map-local svg { display:block; width:100%; max-height:220px; }
.market-pin { position:absolute; transform:translate(-50%,-50%); padding:2px 4px; min-height:44px;
  min-width:44px; max-width:76px; line-height:1.04;
  border:0; border-radius:7px; display:grid; align-content:center; text-align:center; gap:0;
  background:transparent; color:#422e37;
  font-weight:700 !important; font-size:10px !important; }
.market-pin:hover,.market-pin:focus-visible { z-index:2; }
.market-pin[aria-pressed="true"] strong { background:#734a59; color:#ffedc5; outline:2px solid #ffffff; }
.market-pin:disabled { color:#654e49; cursor:default; }
.market-pin span { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); font-size:15px; line-height:1; color:#603c3e; text-shadow:0 1px #fff3cc; }
.market-pin strong { position:absolute; left:50%; top:calc(50% + 8px); transform:translateX(-50%); white-space:nowrap; border-radius:4px; background:#fff0cde8; padding:2px 3px; box-shadow:0 1px 2px #4d473333; }
.market-pin:disabled strong { background:#dbc299; }
.market-map-position { position:absolute; z-index:3; width:12px; height:12px; background:#c33736; box-shadow:0 0 0 1px #692d31; border:2px solid #fff1d2;
  border-radius:50%; transform:translate(-50%,-50%); pointer-events:none; }
.market-map-help { margin-top:8px !important; }
.market-map-help small { margin-top:4px; }
.market-dialogue .market-panel { align-self:end; margin-bottom:clamp(0px,5vh,50px); }
.market-dialogue .market-panel p { min-height:2.7em; }
.market-dialogue .market-panel p.market-typing { cursor:pointer; }
.market-type-rest { opacity:0; }
@media (max-width:530px) {
  .market-ui { font-size:13px; }
  .market-top {
    grid-template-columns:minmax(0,1fr) auto;
    grid-template-areas:"vitals tools" "center center";
    gap:6px 8px;
  }
  .market-vitals { justify-self:start; padding:7px 7px 7px; }
  .market-hearts { font-size:19px; letter-spacing:1px; }
  .market-tea { font-size:10px; }
  .market-heading strong { font-size:14px; }
  .market-heading small { font-size:9px; }
  .market-tool { padding:3px 5px; font-size:12px; }
  .market-use { min-width:155px; }
}
@media (orientation:landscape) and (max-height:510px) {
  .market-center { gap:4px; }
  .market-touch .market-use { bottom:max(6px,env(safe-area-inset-bottom)); }
  .market-heading small { display:none; }
  .market-objectives,.market-toast {
    max-width:100%; min-width:0; font-size:11px;
  }
  .market-objective,.market-vault-offer,.market-vault-status,.market-toast { padding:3px 8px; font-size:11px; }
  .market-tutorial-card { padding:7px 9px; gap:4px; }
  .market-title .market-panel { padding-top:24px; background:var(--night); }
}
`;
