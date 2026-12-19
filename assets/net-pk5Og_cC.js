(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var e={cut:{word:`לחתוך`,icon:`knife`},cook:{word:`לבשל`,icon:`pot`},assemble:{word:`להרכיב`,icon:`hands`},bake:{word:`לאפות`,icon:`oven`},serve:{word:`להגיש`,icon:`bell`},wash:{word:`לשטוף`,icon:`sponge`}},t={board:`קרש חיתוך`,stove:`כיריים`,assembly:`הרכבה`,oven:`תנור`,window:`הגשה`,sink:`כיור`,pantry:`מזווה`},n={board:{action:`cut`},stove:{action:`cook`},assembly:{action:`assemble`},oven:{action:`bake`},window:{action:`serve`},sink:{action:`wash`}},r={cut:3,wash:2,assemble:1,serve:1,cookTime:3.2,bakeTime:3.6,stirBoost:.35,burnAfter:6.5},i={salad:{ingredients:[{type:`tomato`,steps:[`cut`,`assemble`]},{type:`lettuce`,steps:[`cut`,`assemble`]}],after:[`serve`]},soup:{ingredients:[{type:`tomato`,steps:[`cut`,`cook`,`assemble`]}],after:[`serve`]},burger:{ingredients:[{type:`bun`,steps:[`assemble`]},{type:`patty`,steps:[`cook`,`assemble`]},{type:`lettuce`,steps:[`cut`,`assemble`]}],after:[`serve`]},pizza:{ingredients:[{type:`dough`,steps:[`assemble`]},{type:`sauce`,steps:[`assemble`]},{type:`cheese`,steps:[`assemble`]}],after:[`bake`,`serve`]}},a=[{id:1,kind:`belt`,recipes:[`salad`],stations:[`board`,`assembly`,`window`],maxOrders:2,duration:120,stars:[2,4,6]},{id:2,kind:`belt`,recipes:[`salad`,`soup`],stations:[`board`,`stove`,`assembly`,`window`],maxOrders:2,duration:120,stars:[3,5,8]},{id:3,kind:`belt`,recipes:[`soup`,`burger`],stations:[`board`,`stove`,`assembly`,`window`,`sink`],maxOrders:2,duration:130,stars:[3,5,8]},{id:4,kind:`belt`,recipes:[`burger`,`salad`],stations:[`board`,`stove`,`assembly`,`window`,`sink`],maxOrders:3,duration:140,stars:[3,5,8]},{id:5,kind:`belt`,recipes:[`pizza`,`burger`],stations:[`board`,`stove`,`assembly`,`oven`,`window`,`sink`],maxOrders:3,duration:150,stars:[3,6,9]},{id:6,kind:`carousel`,recipes:[`salad`,`soup`],stations:[`board`,`stove`,`assembly`,`window`,`board`,`stove`,`assembly`,`sink`],maxOrders:2,duration:140,rotateEvery:7,stars:[2,5,7]},{id:7,kind:`carousel`,recipes:[`burger`,`pizza`],stations:[`board`,`stove`,`assembly`,`oven`,`window`,`sink`,`stove`,`assembly`],maxOrders:3,duration:150,rotateEvery:6,stars:[2,4,6]},{id:8,kind:`carousel`,recipes:[`salad`,`soup`,`burger`,`pizza`],stations:[`board`,`stove`,`assembly`,`oven`,`window`,`sink`,`board`,`assembly`],maxOrders:3,duration:160,rotateEvery:5.5,stars:[3,5,8]}],o=[{id:0,kind:`bear`,name:`דובי`,color:`#e8483b`,dark:`#a8281f`,light:`#ffd0c8`},{id:1,kind:`chick`,name:`אפרוחי`,color:`#f2b318`,dark:`#b07a00`,light:`#fff0b8`},{id:2,kind:`frog`,name:`צפרדי`,color:`#3dbb7b`,dark:`#1f7e4e`,light:`#c9f2dc`},{id:3,kind:`cat`,name:`חתולי`,color:`#3c94dd`,dark:`#1f5e99`,light:`#cfe6fb`}],s=`#3b2416`,c=`#fffaf2`,l={bear:{fur:`#b8542c`,dark:`#7d3418`,paw:`#b8542c`,feet:`#6e2c12`,inner:`#f2b38f`},chick:{fur:`#ffd23f`,dark:`#d9a400`,paw:`#ffd23f`,feet:`#f39a1e`,inner:`#fff1a8`},frog:{fur:`#6cc76b`,dark:`#3f9443`,paw:`#6cc76b`,feet:`#3f9443`,inner:`#d8f5c4`},cat:{fur:`#6bb3ea`,dark:`#3f7fb5`,paw:`#6bb3ea`,feet:`#3f7fb5`,inner:`#ffc2d1`}},u={bear:[[88,98],[132,98]],chick:[[90,100],[130,100]],frog:[[72,64],[148,64]],cat:[[90,102],[130,102]]},d=[[74,168],[146,168]];function f(e){let t=o[e],n=l[t.kind];return`
  <ellipse cx="86" cy="244" rx="20" ry="11" fill="${n.feet}" stroke="${s}" stroke-width="5"/>
  <ellipse cx="134" cy="244" rx="20" ry="11" fill="${n.feet}" stroke="${s}" stroke-width="5"/>
  <path d="M64,178 C64,154 82,146 110,146 C138,146 156,154 156,178 L162,228 C163,239 156,245 146,245 L74,245 C64,245 57,239 58,228 Z" fill="${c}" stroke="${s}" stroke-width="5"/>
  <path d="M142,152 C152,158 155,168 155,180 L160,230 C160,238 155,243 148,243 L138,243 Z" fill="#000" opacity=".07"/>
  <path d="M93,148 L84,172 M127,148 L136,172" stroke="${s}" stroke-width="10" stroke-linecap="round"/>
  <path d="M93,148 L84,172 M127,148 L136,172" stroke="${t.color}" stroke-width="5" stroke-linecap="round"/>
  <path d="M82,178 Q82,170 90,170 L130,170 Q138,170 138,178 L145,234 Q146,241 139,241 L81,241 Q74,241 75,234 Z" fill="${t.color}" stroke="${s}" stroke-width="4.5"/>
  <path d="M86,182 L82,230" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
  <rect x="96" y="204" width="28" height="19" rx="6" fill="#fff" fill-opacity=".25" stroke="${s}" stroke-width="3.5"/>
  <circle cx="110" cy="186" r="5" fill="#fff" fill-opacity=".55"/>`}function p(e,t){let n=o[e];return`<g ${t===`frog`?`transform="translate(110 54) scale(.74) translate(-110 -58)"`:``}>
  <path d="M80,60 C64,58 60,38 75,31 C72,13 95,5 106,16 C112,3 133,5 137,18 C151,11 166,26 157,40 C168,48 160,63 143,60 Z" fill="#fff" stroke="${s}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M90,40 Q94,28 104,26 M124,30 Q132,30 136,38" stroke="#e6dccb" stroke-width="4" fill="none" stroke-linecap="round"/>
  <rect x="78" y="50" width="64" height="19" rx="6" fill="${c}" stroke="${s}" stroke-width="5"/>
  <rect x="81" y="58" width="58" height="5" rx="2" fill="${n.color}"/>
  </g>`}function m(e){let t=o[e].kind,n=l[t],r=(e,t)=>`<ellipse cx="${e}" cy="${t}" rx="7" ry="9" fill="${s}"/><circle cx="${e+2.5}" cy="${t-3}" r="2.6" fill="#fff"/>`,i=(e=122)=>`<ellipse cx="76" cy="${e}" rx="10" ry="6" fill="#ff6f6f" opacity=".45"/><ellipse cx="144" cy="${e}" rx="10" ry="6" fill="#ff6f6f" opacity=".45"/>`;if(t===`bear`)return`
    <circle cx="66" cy="62" r="20" fill="${n.fur}" stroke="${s}" stroke-width="5"/><circle cx="66" cy="62" r="10" fill="${n.inner}"/>
    <circle cx="154" cy="62" r="20" fill="${n.fur}" stroke="${s}" stroke-width="5"/><circle cx="154" cy="62" r="10" fill="${n.inner}"/>
    <circle cx="110" cy="106" r="56" fill="${n.fur}" stroke="${s}" stroke-width="5"/>
    <path d="M150,72 C170,98 164,140 128,158 C150,140 158,108 150,72 Z" fill="#000" opacity=".1"/>
    <ellipse cx="110" cy="128" rx="30" ry="22" fill="#f6dcc0" stroke="${s}" stroke-width="4"/>
    <ellipse cx="110" cy="117" rx="11" ry="8" fill="${s}"/><ellipse cx="107" cy="114" rx="3.5" ry="2" fill="#fff" opacity=".7"/>
    <path d="M110,124 L110,131 M99,131 Q104.5,139 110,131 Q115.5,139 121,131" stroke="${s}" stroke-width="4" fill="none" stroke-linecap="round"/>
    ${r(88,98)}${r(132,98)}${i(124)}
    ${p(e,t)}`;if(t===`chick`)return`
    <path d="M58,92 C44,84 46,70 58,74 C50,62 64,58 70,70" fill="${n.fur}" stroke="${s}" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="110" cy="106" r="56" fill="${n.fur}" stroke="${s}" stroke-width="5"/>
    <path d="M150,72 C170,98 164,140 128,158 C150,140 158,108 150,72 Z" fill="#c98a00" opacity=".18"/>
    <path d="M94,118 Q110,104 126,118 L110,124 Z" fill="#ff9f1c" stroke="${s}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M96,119 L124,119 Q112,138 110,138 Q108,138 96,119 Z" fill="#f07d0a" stroke="${s}" stroke-width="4" stroke-linejoin="round"/>
    ${r(90,100)}${r(130,100)}${i(124)}
    ${p(e,t)}`;if(t===`frog`){let r=e=>`<circle cx="${e}" cy="66" r="23" fill="${n.fur}" stroke="${s}" stroke-width="5"/><circle cx="${e}" cy="64" r="14" fill="#fff" stroke="${s}" stroke-width="3"/><circle cx="${e+1}" cy="65" r="7.5" fill="${s}"/><circle cx="${e+3.5}" cy="62" r="2.5" fill="#fff"/>`;return`
    <ellipse cx="110" cy="114" rx="64" ry="50" fill="${n.fur}" stroke="${s}" stroke-width="5"/>
    <path d="M156,86 C178,108 170,146 130,160 C156,142 164,114 156,86 Z" fill="#000" opacity=".1"/>
    ${p(e,t)}
    ${r(72)}${r(148)}
    <path d="M78,122 Q110,152 142,122 Q110,136 78,122 Z" fill="#d6455a" stroke="${s}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M100,138 Q110,132 120,138 Q110,145 100,138 Z" fill="#ff8fa3"/>
    <circle cx="102" cy="108" r="2.5" fill="${s}"/><circle cx="118" cy="108" r="2.5" fill="${s}"/>
    ${i(126)}`}return`
    <path d="M50,92 L50,22 L100,58 Z" fill="${n.fur}" stroke="${s}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M60,76 L59,40 L86,58 Z" fill="${n.inner}"/>
    <path d="M170,92 L170,22 L120,58 Z" fill="${n.fur}" stroke="${s}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M160,76 L161,40 L134,58 Z" fill="${n.inner}"/>
    <circle cx="110" cy="108" r="55" fill="${n.fur}" stroke="${s}" stroke-width="5"/>
    <path d="M150,74 C170,100 164,142 128,160 C150,142 158,110 150,74 Z" fill="#000" opacity=".1"/>
    <path d="M100,62 L102,78 M110,60 L110,78 M120,62 L118,78" stroke="${n.dark}" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="110" cy="132" rx="24" ry="16" fill="#eaf5fd"/>
    <path d="M103,119 L117,119 L110,127 Z" fill="#ff8fab" stroke="${s}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M110,127 L110,132 M100,133 Q105,140 110,132 Q115,140 120,133" stroke="${s}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M86,126 L58,120 M86,132 L58,134 M134,126 L162,120 M134,132 L162,134" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
    ${r(90,102)}${r(130,102)}${i(124)}
    ${p(e,t)}`}function h(e,t,n){let r=l[o[e].kind],[i,a]=d[t],u=t===0?-1:1,f,p;return n===`up`?(f=i+u*50,p=a-50):n===`wave`&&t===1?(f=i+34,p=a-50):(f=i+u*16,p=a+40),`<g class="${n===`wave`&&t===1?`arm-wave`:n===`up`?`arm-up arm-up-${t}`:`arm-idle`}" style="transform-origin:${i}px ${a}px">
    <path d="M${i},${a} L${f},${p}" stroke="${s}" stroke-width="25" stroke-linecap="round"/>
    <path d="M${i},${a} L${f},${p}" stroke="${c}" stroke-width="15" stroke-linecap="round"/>
    <circle cx="${f}" cy="${p}" r="12" fill="${r.paw}" stroke="${s}" stroke-width="4.5"/></g>`}function g(e,{pose:t=`idle`,cls:n=``,shadow:r=!0}={}){return`<svg class="chef ${n}" viewBox="0 0 220 262" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  ${r?`<ellipse cx="110" cy="252" rx="66" ry="10" fill="#000" opacity=".16"/>`:``}
  <g class="chef-body">${f(e)}</g>
  <g class="chef-head" style="transform-origin:110px 150px">${m(e)}</g>
  ${h(e,0,t)}${h(e,1,t)}
  </svg>`}function _(e,{bg:t=!0}={}){let n=o[e];return`<svg class="chef-face" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  ${t?`<circle cx="110" cy="110" r="104" fill="${n.color}" stroke="${s}" stroke-width="7"/><circle cx="110" cy="110" r="92" fill="#fff" fill-opacity=".18"/>`:``}
  <g transform="translate(-16.5 12) scale(1.15)">${m(e)}</g></svg>`}function v(e,t){return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 262" width="440" height="524">${t===`body`?f(e):m(e)}</svg>`}var y=typeof location<`u`&&/\/(download|tv)\/[^/]*$/.test(location.pathname)?`../`:`./`,b=e=>y+`art/`+e;function x(e){return new Promise((t,n)=>{let r=new Image;r.decoding=`async`,r.onload=()=>t(r),r.onerror=()=>n(Error(`art: `+e)),r.src=e})}var S=e=>o[e].kind,C=e=>b(`sprites/face_${S(e)}.png`),w=(e,t=`idle`)=>b(`sprites/chef_${S(e)}_${t}.png`),T=e=>b(`sprites/${e}.png`);function E(e,t,n=``){return`<img class="art ${n}" alt="" draggable="false" src="${e}"${t?` data-fb="${encodeURIComponent(t)}" onerror="this.onerror=null;this.outerHTML=decodeURIComponent(this.dataset.fb)"`:``}>`}var D=`israelb014/mitbach-balagan`,O=`https://israelb014.github.io/mitbach-balagan/`,k=`mitbach-balagan-v1-`,A={debug:1,config:{iceServers:[{urls:`stun:stun.l.google.com:19302`},{urls:`stun:stun1.l.google.com:19302`},{urls:`stun:stun2.l.google.com:19302`}]}};function j(e){let{protocol:t,hostname:n,pathname:r,port:i}=location,a=O;return t!==`http:`&&t!==`https:`||!i&&!n.endsWith(`github.io`)||M()||(a=location.origin+r.replace(/[^/]*$/,``)),`${a}controller.html?room=${e}`}function M(){return!!(window.mbNative||window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())}export{i as C,r as E,a as S,n as T,_,j as a,e as b,b as c,T as d,x as f,d as g,s as h,D as i,w as l,l as m,A as n,M as o,u as p,k as r,E as s,O as t,C as u,v,t as w,o as x,g as y};