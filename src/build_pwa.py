"""Build the installable app from src/fit90.html.

src/fit90.html is the single source. The same file is published as the claude.ai
artifact (synced to the Claude account). This script wraps it into a full HTML
document for GitHub Pages, adds PWA tags, and writes a versioned service worker
so phones pick up new versions.

Run from the repo root:  python3 src/build_pwa.py
"""
import hashlib, json, os
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, "src", "fit90.html"), encoding="utf-8").read()

# The artifact-only viewport hint is meaningless outside claude.ai.
lines = [l for l in src.split("\n") if not l.startswith('<meta name="claude:')]
src = "\n".join(lines)
title_end = src.index("</title>") + len("</title>")

head_extra = """
<meta name="theme-color" content="#121518">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="FIT90">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="description" content="Your 90-day lean-body gym coach: today's workout, weight and reps for every set, rest timer and progress.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icons/icon-192.png">
<script>window.__PWA=true;window.__GCLIENT="866066400886-e6tktbbc1o02m5782hld7vr7q7sh58qg.apps.googleusercontent.com";</script>"""

reset = ('<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
         'body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>')

body = src[:title_end] + head_extra + src[title_end:]
cloud_assets = ["src/fit90-cloud.mjs", "src/supabase-sync.mjs", "vendor/supabase.mjs"]
version_material = [body.encode()] + [(Path(ROOT) / asset).read_bytes() for asset in cloud_assets]
ver = hashlib.sha256(b"".join(version_material)).hexdigest()[:10]

# Register the service worker and keep the app on the latest version by itself:
# checks for a new build on open, when the app comes back to the screen and every 30 min; the new worker
# takes over at once (skipWaiting + claim) and the page reloads itself when it is safe
# (window.fit90CanReload: no rest/cardio timer running and not in the middle of a workout on screen).
sw_reg = """<script>if("serviceWorker" in navigator&&location.protocol.startsWith("http")){addEventListener("load",()=>{
const had=!!navigator.serviceWorker.controller;let pend=false,last=0,iv=null;
const go=()=>{if(!pend)return;let ok=true;try{ok=typeof window.fit90CanReload!=="function"||window.fit90CanReload()}catch(e){}if(ok){pend=false;location.reload()}};
const ready=()=>{if(pend)return;pend=true;go();if(pend){const t=document.getElementById("toast");if(t&&!document.hidden){t.textContent="New version ready. It installs by itself after your workout.";t.hidden=false;setTimeout(()=>{t.hidden=true},4000)}iv=setInterval(go,20000)}};
navigator.serviceWorker.addEventListener("controllerchange",()=>{if(had)ready()});
navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(r=>{
 const chk=()=>{if(Date.now()-last<5*60000)return;last=Date.now();r.update().catch(()=>{})};
 chk();setInterval(()=>{last=0;chk()},30*60000);
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")chk();else go()});
 r.addEventListener("updatefound",()=>{const w=r.installing;w&&w.addEventListener("statechange",()=>{if(w.state==="activated"&&had)ready()})})}).catch(()=>{})})}</script>"""

html = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        + reset + body.replace('<header class="top">', '</head><body><header class="top">', 1)
        + sw_reg + "</body></html>\n")
open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8").write(html)

manifest = {
    "name": "FIT90 Coach", "short_name": "FIT90",
    "description": "90-day lean-body gym coach",
    "id": "./", "start_url": "./?source=pwa", "scope": "./",
    "display": "standalone", "orientation": "portrait",
    "background_color": "#121518", "theme_color": "#121518",
    "lang": "en-IN", "categories": ["health", "fitness", "sports"],
    "icons": [
        {"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ],
    "shortcuts": [
        {"name": "Start today's workout", "short_name": "Workout", "url": "./?action=workout",
         "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"}]},
        {"name": "Weekly check-in", "short_name": "Check-in", "url": "./?action=checkin",
         "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"}]},
    ],
}
json.dump(manifest, open(os.path.join(ROOT, "manifest.webmanifest"), "w"), indent=1)

demos = sorted("demos/" + f for f in os.listdir(os.path.join(ROOT, "demos")) if f.endswith(".jpg"))
sw = """// Generated by src/build_pwa.py. Cache name changes with every build so phones update.
const C="fit90-%s";
const ASSETS=["./","index.html","manifest.webmanifest","icons/icon.svg","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","anthropic-sdk.mjs"].concat(%s);
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>/^fit90-[a-f0-9]{10}(?:-fonts)?$/.test(x)&&x!==C&&x!==C+"-fonts").map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("notificationclick",e=>{e.notification.close();const u=new URL((e.notification.data&&e.notification.data.url)||"./",self.registration.scope).href;
 e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{for(const c of l){if("focus" in c)return c.focus()}return self.clients.openWindow(u)}))});
// Rest-over alert timed here, not in the page: phones freeze a locked page's timers. waitUntil keeps the worker alive until the rest ends.
let restId=0;
self.addEventListener("message",e=>{const d=e.data||{};if(d.t==="restcancel"){restId++;return}if(d.t!=="rest")return;const id=++restId,wait=Math.max(0,Math.min(600000,(+d.end||0)-Date.now()));
 e.waitUntil(new Promise(r=>setTimeout(r,wait)).then(()=>id!==restId?null:self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{
  if(l.some(c=>c.visibilityState==="visible"&&c.focused))return;
  return self.registration.showNotification(d.title||"⏰ REST OVER 💪",{body:d.body||"Time for your next set. Tap to open.",icon:"icons/icon-192.png",badge:"icons/icon-192.png",tag:"fit90-rest",renotify:true,requireInteraction:true,silent:false,vibrate:[600,200,600,200,900],data:{url:"./?action=workout"}})})))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);
 const scope=new URL(self.registration.scope);
 if(u.searchParams.has("fresh"))return;
 if(u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)){
  if(r.mode==="navigate"&&(u.pathname===scope.pathname||u.pathname===scope.pathname+"index.html")){
   e.respondWith(caches.open(C).then(c=>c.match("index.html")).then(m=>m||fetch(r)));return}
  e.respondWith(caches.open(C).then(c=>c.match(r,{ignoreSearch:true})).then(m=>m||fetch(r)));return}
 if(u.hostname.endsWith("fonts.googleapis.com")||u.hostname.endsWith("fonts.gstatic.com")){e.respondWith(caches.open(C+"-fonts").then(c=>c.match(r).then(m=>m||fetch(r).then(res=>{c.put(r,res.clone());return res}))))}
});
""" % (ver, json.dumps(cloud_assets + demos))
open(os.path.join(ROOT, "sw.js"), "w").write(sw)
print("built", ver, len(html), "bytes")
