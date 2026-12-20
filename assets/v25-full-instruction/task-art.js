// Original V25 task artwork and fallback palm renderer; copied without modifying the parent experiment.

// OpenMoji 17.0.0, U+1F590. Original paths © OpenMoji contributors,
// CC BY-SA 4.0; recolored for the experiment. No asynchronous image load.
const PALM_FILL = "M66,38c-1.3062-3.5-7.0171-2.7539-11.3713,.06-1.7618,1.1387-3.2292,1.8673-7.4167,2.7215-1.8333,0-2.2391-1.9534-1.8836-3.8665l4.199-23.441c1.195-5.9529-6.1175-8.14-7.5747-2.0134l-3.6565,20.4129c-1.8394,5.0852-2.515,0-2.515,0l-1.0147-21.9877c0-7.9583-7.82-8.4583-7.82,0l.9266,20.08c.4115,7.9309-1.512,3.4622-1.512,2.8356l-3.677-17.8734c-1.7743-7.5312-8.8056-5.5938-7.54,1.2692l3.4159,15.935c.5643,3.6861-2.3321,1.9393-2.8394,1.0535l-3.3419-7.7057c-2.7812-5.8647-8.75-3.521-6.8125,2.2915l5.6038,14.2809c.5393,1.5454,.9435,3.1347,1.2083,4.75,0,4,2.584,12.2077,4.7282,14.3519,7.695,7.695,20.1711,7.695,27.8661,0h0c5.1557-5.7893,7.6245-8.2154,9.6557-12.6529l12.3717-8.5014-1-2Z";
const PALM_OUTLINE = "M47.9476,40.8241c1.0524,.1759,6.0224-2.6225,8.1478-4.0255,.1078-.0712,.2223-.1421,.3474-.213,4.0767-2.3119,7.0259-3.05,9.5563,.3959,.9708,1.3945,1.6556,4.3672-.0631,4.7371-7.936,2.2814-13.936,10.2814-13.936,10.2814-2.0073,2.3086-4.9867,6.8747-7.027,9.1543-7.2576,8.1088-22.24,9.3151-27.8661,0-2.5855-4.28-4.28-14.3835-5.9365-19.1019-1.2704-3.6188-5.6042-14.2812-5.6042-14.2812-1.9375-5.8125,4.0313-8.1562,6.8125-2.2912l3.1633,7.2935c.9192,2.1543,3.5826,3.0451,3.0183-.641l-3.4165-15.9358c-1.2651-6.863,5.7662-8.8,7.5405-1.2692l3.677,17.8734c0,.6266,1.9235,5.0953,1.512-2.8356l-.9266-20.0795c0-8.4583,7.82-7.9583,7.82,0l1.0147,21.9877s.6756,5.0852,2.515,0l3.6565-20.4127c1.4572-6.127,8.77-3.94,7.5747,2.0134l-4.199,23.441c-.3555,1.9131,.05,3.8665,1.8836,3.8665l.7354,.0424Z";
let palmFillPath=null,palmOutlinePath=null;
function drawOpenSourcePalm(ctx, cx, cy, size, hand = "Right", alpha = 1) {
  // Path2D is supported by current desktop/mobile experiment browsers.
  // Drawing the vector directly means the first frame and every later frame
  // have the exact same hand illustration, color and orientation.
  if(!palmFillPath){palmFillPath=new Path2D(PALM_FILL);palmOutlinePath=new Path2D(PALM_OUTLINE)}
  ctx.save();ctx.globalAlpha=alpha;ctx.translate(cx,cy);
  if(hand==="Right")ctx.scale(-1,1);
  ctx.scale(size/72,size/72);ctx.translate(-36,-36);
  ctx.fillStyle="#dcf6ff";ctx.fill(palmFillPath);
  ctx.strokeStyle="#0c1627";ctx.lineWidth=2.2;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke(palmOutlinePath);
  ctx.restore();return true;
}

const GEM_STYLES = [
  { name: "ruby",     light: "#ff9bb0", mid: "#f04468", dark: "#8d1436", glow: "rgba(255,74,112,0.34)" },
  { name: "emerald",  light: "#91f2c1", mid: "#25b979", dark: "#08734a", glow: "rgba(48,208,137,0.32)" },
  { name: "sapphire", light: "#9fc8ff", mid: "#4a86e8", dark: "#244a9b", glow: "rgba(82,142,255,0.34)" },
  { name: "amethyst", light: "#d7b3ff", mid: "#9b62db", dark: "#5b2f96", glow: "rgba(168,100,235,0.34)" },
  { name: "amber",    light: "#ffe3a1", mid: "#f6ad3c", dark: "#a65b12", glow: "rgba(255,183,67,0.34)" },
  { name: "diamond",  light: "#f0fbff", mid: "#9fdceb", dark: "#4a8394", glow: "rgba(188,240,255,0.36)" },
];


function drawTreasureCompassCursor(ctx, cx, cy) {
  const r = 9.5;
  ctx.save();

  /* Small compass token: game-themed but still has an unambiguous center. */
  ctx.shadowBlur = 8;
  ctx.shadowColor = "rgba(183,223,255,0.24)";
  ctx.fillStyle = "#12243f";
  ctx.strokeStyle = "#c9e6ff";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI*2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;

  /* Four-point compass rose. */
  ctx.fillStyle = "#e8f4ff";
  ctx.beginPath();
  ctx.moveTo(cx, cy-r*0.66);
  ctx.lineTo(cx+r*0.22, cy-r*0.18);
  ctx.lineTo(cx+r*0.66, cy);
  ctx.lineTo(cx+r*0.22, cy+r*0.18);
  ctx.lineTo(cx, cy+r*0.66);
  ctx.lineTo(cx-r*0.22, cy+r*0.18);
  ctx.lineTo(cx-r*0.66, cy);
  ctx.lineTo(cx-r*0.22, cy-r*0.18);
  ctx.closePath();
  ctx.fill();

  /* The white CENTER is scored; the decorative compass ring isn't a hitbox. */
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(cx, cy, 3.2, 0, Math.PI*2);
  ctx.fill();

  ctx.restore();
}



function gemPolygon(styleIndex, cx, cy, r) {
  const k = styleIndex % GEM_STYLES.length;
  if (k === 0) return [[cx,cy-r],[cx+r*0.82,cy-r*0.18],[cx+r*0.48,cy+r],[cx-r*0.48,cy+r],[cx-r*0.82,cy-r*0.18]];
  if (k === 1) return [[cx-r*0.60,cy-r],[cx+r*0.60,cy-r],[cx+r,cy-r*0.48],[cx+r,cy+r*0.48],[cx+r*0.60,cy+r],[cx-r*0.60,cy+r],[cx-r,cy+r*0.48],[cx-r,cy-r*0.48]];
  if (k === 2) return [[cx,cy-r],[cx+r*0.88,cy-r*0.48],[cx+r*0.88,cy+r*0.48],[cx,cy+r],[cx-r*0.88,cy+r*0.48],[cx-r*0.88,cy-r*0.48]];
  if (k === 3) return [[cx,cy-r],[cx+r*0.62,cy-r*0.62],[cx+r*0.88,cy],[cx+r*0.55,cy+r*0.78],[cx,cy+r],[cx-r*0.55,cy+r*0.78],[cx-r*0.88,cy],[cx-r*0.62,cy-r*0.62]];
  if (k === 4) return [[cx,cy-r],[cx+r,cy],[cx,cy+r],[cx-r,cy]];
  return [[cx-r*0.72,cy-r*0.50],[cx-r*0.38,cy-r],[cx+r*0.38,cy-r],[cx+r*0.72,cy-r*0.50],[cx,cy+r]];
}

function pathPolygon(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function drawGem(ctx, cx, cy, size, styleIndex, tMs = 0) {
  const style = GEM_STYLES[styleIndex % GEM_STYLES.length];
  const pts = gemPolygon(styleIndex, cx, cy, size);
  const pulse = 0.5 + 0.5*Math.sin(tMs/420 + styleIndex*0.7);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const halo = ctx.createRadialGradient(cx, cy, size*0.08, cx, cy, size*(1.48 + 0.08*pulse));
  halo.addColorStop(0, style.glow);
  halo.addColorStop(0.55, style.glow.replace(/0\.3[24-6]/, "0.16"));
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.84 + 0.16*pulse;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, size*1.64, 0, Math.PI*2);
  ctx.fill();
  ctx.globalAlpha = 1;

  /* Dark silhouette followed by a bright crystal edge remains sharp under scaling. */
  ctx.shadowBlur = 16 + 4*pulse;
  ctx.shadowColor = style.glow;
  ctx.lineWidth = Math.max(3.4, size*0.17);
  ctx.strokeStyle = "rgba(8,18,38,0.92)";
  pathPolygon(ctx, pts);
  ctx.stroke();

  const fill = ctx.createLinearGradient(cx-size, cy-size, cx+size, cy+size);
  fill.addColorStop(0, style.light);
  fill.addColorStop(0.38, style.mid);
  fill.addColorStop(1, style.dark);
  ctx.fillStyle = fill;
  pathPolygon(ctx, pts);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1.8, size*0.095);
  ctx.strokeStyle = "rgba(255,255,255,0.90)";
  pathPolygon(ctx, pts);
  ctx.stroke();

  /* Multi-plane facets: clear crystal structure without adding a center target dot. */
  const top = pts[0];
  const right = pts[Math.max(1, Math.floor(pts.length * 0.30))];
  const leftPt = pts[Math.max(1, Math.floor(pts.length * 0.72))];
  const innerTop = [cx, cy-size*0.28];
  const innerLeft = [cx-size*0.27, cy-size*0.05];
  const innerRight = [cx+size*0.29, cy-size*0.04];
  const innerBottom = [cx, cy+size*0.46];

  ctx.fillStyle = "rgba(255,255,255,0.10)";
  ctx.beginPath();
  ctx.moveTo(top[0], top[1]);
  ctx.lineTo(innerLeft[0], innerLeft[1]);
  ctx.lineTo(innerTop[0], innerTop[1]);
  ctx.lineTo(innerRight[0], innerRight[1]);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = Math.max(1.0, size*0.055);
  ctx.strokeStyle = "rgba(255,255,255,0.34)";
  ctx.beginPath();
  ctx.moveTo(top[0], top[1]);
  ctx.lineTo(innerTop[0], innerTop[1]);
  ctx.lineTo(right[0], right[1]);
  ctx.moveTo(top[0], top[1]);
  ctx.lineTo(innerTop[0], innerTop[1]);
  ctx.lineTo(leftPt[0], leftPt[1]);
  ctx.moveTo(innerLeft[0], innerLeft[1]);
  ctx.lineTo(innerBottom[0], innerBottom[1]);
  ctx.lineTo(innerRight[0], innerRight[1]);
  ctx.stroke();

  /* Angled specular glint. */
  ctx.save();
  ctx.translate(cx - size*0.26, cy - size*0.34);
  ctx.rotate(-0.45);
  ctx.fillStyle = `rgba(255,255,255,${0.66 + 0.18*pulse})`;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-size*0.18, -size*0.05, size*0.36, size*0.10, size*0.05);
  else ctx.rect(-size*0.18, -size*0.05, size*0.36, size*0.10);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}


export { drawOpenSourcePalm, drawTreasureCompassCursor, drawGem };
