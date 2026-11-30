"use strict";

// Native archive geometry remains in shelf units. The vinyl array render has two pixels per legacy array pixel.
let vinylShelf;
function vinylArray() {
    if (!vinylShelf) {
        const j = vinylAssets().shelf.array, half = p => p.map(v => v/2);
        vinylShelf = {cover:j.cover.map(half), spine:j.spine.map(half), origin:half(j.origin), center:half(j.center),
            axes:{x:half(j.axes.x), y:half(j.axes.y), z:half(j.axes.z)}};
    }
    return vinylShelf;
}

const CRATE_PITCH=.22, CRATE_LIP=1, CRATE_FLOOR=-.18;
const CRATE_HALF_JACKET=1.94;
const CRATE_UPRIGHT=.28, CRATE_TIPPED=-1.06, JACKET_THICKNESS=.01;
// Reserve the full swing ahead of the stack. Each sleeve pivots in its own slot.
const CRATE_SWING_ROOM=-2*CRATE_HALF_JACKET*Math.sin(CRATE_TIPPED);
function crateDepth(slot,albumCount) {
    const swingRoom=albumCount>1 ? CRATE_SWING_ROOM : 0;
    return CRATE_LIP+.24+swingRoom+slot*CRATE_PITCH;
}
function crateRearDepth(albumCount) {
    const rearLean=2*CRATE_HALF_JACKET*Math.sin(CRATE_UPRIGHT);
    return crateDepth(Math.max(0,albumCount-1),albumCount)+rearLean+.24;
}

let crateTimber;
const crateMarbles=new Map();
const finishImages=new Map();
function finishImage(key) {
    if (!finishImages.has(key)) {
        const path=VINYL_DIR+"finishes\\"+key+".jpg";
        finishImages.set(key,utils.IsFile(path) ? d2d.Image(path) : null);
    }
    return finishImages.get(key);
}
function crateWood() {
    if (crateTimber===undefined) {
        const path=VINYL_DIR+"room-deck\\walnut.png";
        crateTimber=utils.IsFile(path) ? d2d.Image(path) :
            vinylWoodPlate()?.Clone(840,1100,2100,330).Resize(700,110);
    }
    return crateTimber;
}
function crateBoardTexture(front) {
    const finish=IMMERSION.rackFinish;
    if (finish==="wood") return crateWood();
    if (finish==="natural-walnut") return finishImage(finish);
    if (!crateMarbles.has(finish)) {
        const path=VINYL_DIR+"stage\\"+finish+".jpg";
        const plate=utils.IsFile(path) ? d2d.Image(path) : null;
        crateMarbles.set(finish,{short:plate?.Clone(120,100,1560,360),long:plate?.Clone(300,480,2160,320)});
    }
    const material=crateMarbles.get(finish);
    return front ? material.short : material.long;
}
function drawCrateBoards(gr, gi, origin, k, rear, side, view) {
    const {x, y, z} = (view.array || vinylArray()).axes, front = CRATE_LIP;
    const project = (across, along, height) => origin.map((o, i) =>
        o + k * (across * x[i] + along * y[i] + height * z[i]));
    const {alpha,tint}=view;
    const color=c=>withAlpha(mix(c,fadeBg(),tint),alpha/255);
    const fill=(q,c)=>gr.FillPolygon(color(c),0,q.flat());
    function band(a,b,top,bottom) {
        return [project(...a,top),project(...b,top),project(...b,bottom),project(...a,bottom)];
    }
    // Each cap meets its neighbours along a shared diagonal at the corner.
    // The two far panels expose their inner faces when looking into the box.
    function board(outerA,outerB,innerA,innerB,shade,lengthwise,inside=false) {
        const height=.86, a=inside ? innerA : outerA, b=inside ? innerB : outerB;
        const texture=crateBoardTexture(!lengthwise);
        const face=band(a,b,height,-.27);
        const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if (texture) {
            const repeatLength=18;
            const segments=lengthwise ? Math.ceil(length/repeatLength) : 1;
            for (let i=0;i<segments;i++) {
                const t0=i*repeatLength/length, t1=lengthwise ? Math.min(1,(i+1)*repeatLength/length) : 1;
                const points=band(vinylMix(a,b,t0),vinylMix(a,b,t1),height,-.27);
                const fraction=lengthwise ? (t1-t0)*length/repeatLength : .25;
                if (i%2) [points[0],points[1],points[2],points[3]]=[points[1],points[0],points[3],points[2]];
                quadImage(gr,texture,points,0,0,1,alpha,[0,0,texture.Width*fraction,texture.Height*.25]);
            }
        } else fill(face,0xff704324);
        gr.FillPolygon(withAlpha(0xff201408,shade*alpha/255),0,face.flat());
        if (tint) gr.FillPolygon(withAlpha(fadeBg(),tint*alpha/255),0,face.flat());
        if (!inside) {
            fill(band(a,b,-.27,-.45),0xff727574);
            fill(band(a,b,-.27,-.31),0xffa9aeac);
        }
        const cap=[outerA,outerB,innerB,innerA].map(point=>project(...point,height));
        fill(cap,0xffd7a364);
        fill(band(a,b,height,height-.062),0xffb77c3e);
        if (side!=="back" && alpha>160) {
            view.hit({gi,quad:band(a,b,height,-.45),board:true});
            view.hit({gi,quad:cap,board:true});
        }
    }
    if (side==="right") {
        board([2.12,rear],[2.12,front],[1.98,rear-.14],[1.98,front+.14],.21,true);
        fill(band([2.12,front+.055],[2.12,front],.80,-.27),0xffbc814a);
    } else if (side==="front") {
        board([-2.12,front],[2.12,front],[-1.98,front+.14],[1.98,front+.14],.08,false);
        for (const x of [-2.12,2.075]) fill(band([x,front],[x+.045,front],.80,-.27),0xffbc814a);
        const plate=band([-.36,front],[.36,front],-.29,-.43);
        fill(plate,0xffbcc1bd);
        const width=Math.hypot(...crateDelta(plate[1],plate[0]));
        if (width>=dp(22)) {
            const height=Math.hypot(...crateDelta(plate[3],plate[0]));
            const [a,b,,d]=plate;
            gr.SetTransform(new Float32Array([(b[0]-a[0])/width,(b[1]-a[1])/width,
                (d[0]-a[0])/height,(d[1]-a[1])/height,...a]));
            gr.DrawText("ROW "+(gi+1),font(7,600),color(0xff202222),0,-height*.21,width,height*1.42,DT_CENTER_SINGLE);
            gr.ResetTransform();
        }
    } else {
        fill([project(-2.12,rear,CRATE_FLOOR),project(2.12,rear,CRATE_FLOOR),
            project(2.12,front,CRATE_FLOOR),project(-2.12,front,CRATE_FLOOR)],0xff4d3427);
        board([-2.12,rear],[2.12,rear],[-1.98,rear-.14],[1.98,rear-.14],.26,false,true);
        board([-2.12,rear],[-2.12,front],[-1.98,rear-.14],[-1.98,front+.14],.36,true,true);
    }
}

function drawVinylCrate(gr,gi,row,r,origin,k,first,last,view) {
    const array=view.array || vinylArray(), ax=array.axes, scroll=(view.scroll ?? r.scroll.x)*CRATE_PITCH, rear=crateRearDepth(row.albums.length);
    const project=(y,z=0)=>origin.map((p,i)=>p+(y*ax.y[i]+z*ax.z[i])*k);
    const railOrigin=project(-scroll);
    drawCrateBoards(gr,gi,railOrigin,k,rear,"back",view);
    const items=[];
    for (let i=first;i<=last;i++) {
        const isSel=i===view.selected, lift=isSel ? view.lift : 0;
        const pose=cratePose(i,r.flip.x,lift,array), y=crateDepth(slotOf(row,i),row.albums.length)-scroll;
        items.push({gi,i,a:row.albums[i],isSel,y,z:LIFT_OUT*lift,pose,
            close:100+(pose.back ? i : -i)+lift*100});
    }
    crateLayers(items,r.flip.x,view.lift);
    items.sort((p,q)=>p.close-q.close);
    for (const it of items) drawCrateJacket(gr,it,...project(it.y,it.z),k,view);
    drawCrateBoards(gr,gi,railOrigin,k,rear,"front",view);
    drawCrateBoards(gr,gi,railOrigin,k,rear,"right",view);
}

const crateCross = (a, b) => a[0] * b[1] - a[1] * b[0];
const crateDelta = (a, b) => [a[0] - b[0], a[1] - b[1]];
const jacketRigs=new WeakMap();

function crateShell(angle,jacketRig) {
    const { axes, hinge, width, height, halfThickness } = jacketRig;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const rise = axes.z.map((z, i) => height * (cos * z + sin * axes.y[i]));
    const offset = axes.y.map((y, i) => halfThickness * (cos * y - sin * axes.z[i]));
    const mid = [
        [hinge[0][0] + rise[0], hinge[0][1] + rise[1]],
        [hinge[1][0] + rise[0], hinge[1][1] + rise[1]],
        hinge[1], hinge[0]
    ];
    const front = mid.map(([x, y]) => [x - offset[0], y - offset[1]]);
    const rear = mid.map(([x, y]) => [x + offset[0], y + offset[1]]);
    const area = crateCross(width, rise), back = area > 0;
    // Winding follows the front artwork. Each outward-facing perimeter quad has the same screen winding.
    const edges = [];
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const edge = crateDelta(mid[j], mid[i]);
        const breadth = crateCross(offset, edge) * 2;
        if (breadth > 0.001) edges.push({
            quad: [front[j], front[i], rear[i], rear[j]], side: i, width: breadth / Math.hypot(...edge)
        });
    }
    // The back reads from the front of the crate, with its printed top along the hinge.
    const face = back ? [rear[1], rear[0], rear[3], rear[2]] : front;
    const art = back ? [rear[3], rear[2], rear[1], rear[0]] : front;
    return { face, art, edges, back, cos, sin, height,
        center: [(mid[0][0] + mid[2][0]) / 2, (mid[0][1] + mid[2][1]) / 2],
        faceWidth: Math.abs(area) / Math.hypot(...width) };
}

function cratePose(index, cursor, lift, array=vinylArray()) {
    let jacketRig=jacketRigs.get(array);
    if (!jacketRig) {
        const {origin,axes}=array;
        const hinge=[-CRATE_HALF_JACKET,CRATE_HALF_JACKET].map(x=>
            origin.map((v,i)=>v+x*axes.x[i]+CRATE_FLOOR*axes.z[i]));
        const width=crateDelta(hinge[1],hinge[0]), height=2*CRATE_HALF_JACKET;
        jacketRig = { axes, hinge, width, height, halfThickness: JACKET_THICKNESS * width[0] / axes.x[0] / 2 };
        jacketRig.upright = crateShell(CRATE_UPRIGHT,jacketRig);
        jacketRig.tipped = crateShell(CRATE_TIPPED,jacketRig);
        jacketRigs.set(array,jacketRig);
    }
    const phase = clamp(cursor - index, 0, 1);
    if (!lift && phase === 0) return jacketRig.upright;
    if (!lift && phase === 1) return jacketRig.tipped;
    return crateShell(lerp(CRATE_UPRIGHT, CRATE_TIPPED, easeInOut(phase)) * (1 - lift),jacketRig);
}

const jacketLuma = rgb => rgb.reduce((n, v, i) => {
    const c = v / 255;
    return n + (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
}, 0);
const jacketColor = ([r, g, b]) => (0xff000000 | (r << 16) | (g << 8) | b) >>> 0;
const jacketChroma = rgb => Math.max(...rgb) - Math.min(...rgb);
const jacketDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const jacketContrast = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
const JACKET_LIGHT_INK = [255, 249, 238], JACKET_DARK_INK = [8, 7, 6];

function jacketPalette(base, accent) {
    const color = jacketColor(base), light = jacketLuma(base);
    const ink = jacketColor(jacketContrast(light, jacketLuma(JACKET_LIGHT_INK)) > jacketContrast(light, jacketLuma(JACKET_DARK_INK))
        ? JACKET_LIGHT_INK : JACKET_DARK_INK);
    const rule = accent ? jacketColor(accent) : mix(color, ink, .42);
    return { base: color, strip: mix(color, 0xff080706, .13), ink, rule };
}

const JACKET_STOCK = jacketPalette([210, 200, 181], null);
function sampleJacketPalette(img) {
    const size = 32, border = 3;
    const pixels = img.Resize(size, size, 2).GetPixelData("bgra32");
    if (!pixels || pixels.length < size * size * 4) return JACKET_STOCK;
    const bins = new Map();
    let total = 0;
    for (let y = border; y < size - border; y++) for (let x = border; x < size - border; x++) {
        const i = (y * size + x) * 4;
        if (pixels[i + 3] < 128) continue;
        const b = pixels[i], g = pixels[i + 1], r = pixels[i + 2];
        const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
        const bin = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
        bin.n++; bin.r += r; bin.g += g; bin.b += b;
        bins.set(key, bin);
        total++;
    }
    if (!total) return JACKET_STOCK;
    const colors = [...bins.values()].map(bin => ({
        n: bin.n, rgb: [bin.r, bin.g, bin.b].map(v => v / bin.n)
    })).sort((a, b) => b.n - a.n);
    const clusters = [];
    for (const color of colors) {
        const nearby = clusters.find(c => jacketDistance(c.rgb, color.rgb) < 44);
        if (nearby) {
            nearby.rgb = nearby.rgb.map((v, i) => lerp(v, color.rgb[i], color.n / (nearby.n + color.n)));
            nearby.n += color.n;
        } else clusters.push(color);
    }
    clusters.sort((a, b) => b.n - a.n);
    const base = clusters[0].rgb.map(Math.round);
    let score = 0, accent = null;
    for (const { rgb, n } of clusters) {
        const distance = jacketDistance(base, rgb);
        if (n < total * .045 || distance < 48 || jacketChroma(rgb) < 24) continue;
        const weight = distance * Math.sqrt(n) * (.65 + jacketChroma(rgb) / 255);
        if (weight > score) { score = weight; accent = rgb.map(Math.round); }
    }
    if (!accent && jacketChroma(base) < 24) {
        const gray = Math.round(.2126 * base[0] + .7152 * base[1] + .0722 * base[2]);
        return jacketPalette([gray, gray, gray], null);
    }
    return jacketPalette(base, accent);
}

// Palette revisions and scan misses outlive the bounded bitmap cache.
const jacketPalettes = new Map(), jacketBacks = new Map(), jacketScanPending = new Map(), jacketNoScan = new Set();
const jacketPaletteQueue = new Set();
let jacketPaletteTimer = 0, jacketPrepareTimer = 0;
let jacketWantedPalette = new Set(), jacketWantedBitmaps = new Set();
const jacketPrintKey = a => "print:" + a.key;
const jacketScanKey = key => "scan:" + key;
const JACKET_TRACK_LIMIT = 12;
const jacketTrackLists = new WeakMap();
let jacketPrintFonts, jacketGrainBrushes;

function drawJacketGrain(gr,size) {
    jacketGrainBrushes ??= ["dark","light"].flatMap(mode=>{
        const path=THEME_ROOT+"assets\\grain-"+mode+".png";
        return utils.IsFile(path) ? [d2d.Brush(3,d2d.Image(path),0)] : [];
    });
    // Apply a little more grain than on the UI so it survives the sleeve's perspective scaling.
    for (const brush of jacketGrainBrushes) {
        gr.FillSolidRect(0,0,size,size,brush);
        gr.FillSolidRect(0,0,size,size,brush);
    }
}

function jacketTrackList(album) {
    const saved = jacketTrackLists.get(album);
    if (saved) return saved;
    const songs = album.online?.songs;
    const handles = songs ? null : albumHandles(album);
    if (!songs && !handles) return null;
    const total = songs ? songs.length : handles.Count;
    const titles = Array.from({ length: Math.min(total, JACKET_TRACK_LIMIT) }, (_, i) =>
        songs ? songs[i].title : TF_TITLE.EvalWithMetadb(handles[i]));
    const list = { titles, total };
    jacketTrackLists.set(album, list);
    return list;
}

function keepJacketBitmap(key, entry) {
    jacketBacks.delete(key);
    jacketBacks.set(key, entry);
    if (jacketBacks.size > 48) {
        for (const id of jacketBacks.keys()) {
            if (!jacketWantedBitmaps.has(id)) { jacketBacks.delete(id); break; }
        }
    }
}

function fitJacketTrack(gr, title, font, width) {
    const line = title.replace(/\s+/g, " ").trim() || tr("UNTITLED");
    if (gr.CalcTextWidth(line, font, true) <= width) return line;
    const chars = Array.from(line);
    const ending = n => chars.slice(0, n).join("").trimEnd() + "\u2026";
    let lo = 0, hi = chars.length - 1;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (gr.CalcTextWidth(ending(mid), font, true) <= width) lo = mid;
        else hi = mid - 1;
    }
    return ending(lo);
}

function prepareJacketPrint(a) {
    const cover = coverKey(a), key = jacketPrintKey(a);
    const palette = jacketPalettes.get(cover)?.palette || JACKET_STOCK;
    const album = albumOf(a) || a;
    const list = jacketTrackList(album);
    const saved = jacketBacks.get(key);
    if (saved && saved.palette === palette && saved.list === list) {
        keepJacketBitmap(key, saved);
        return;
    }
    if (!jacketPrintFonts) jacketPrintFonts = {
        track: d2d.Font("Segoe UI", 20.4, 0),
        small: d2d.Font("Geist Mono", 14.4, 0)
    };
    const size = 640, line = 32.4, colWidth = 168;
    const { track, small } = jacketPrintFonts;
    const img = d2d.CreateImage(size, size), gr = img.GetGraphics();
    try {
        gr.FillSolidRect(0, 0, size, size, palette.base);
        drawJacketGrain(gr,size);
        if (list?.titles.length) {
            const { titles, total } = list;
            const columns = titles.length > 6 ? 2 : 1;
            const rows = Math.ceil(titles.length / columns), more = total > titles.length;
            const top = (size - line * (rows + Number(more))) / 2;
            const left = (size - columns * colWidth) / 2;
            titles.forEach((title, i) => {
                const x = left + Math.floor(i / rows) * colWidth, y = top + i % rows * line;
                gr.DrawString(pad(i + 1, 2), small, palette.ink, x, y, 21, line, DT_SINGLE);
                const fitted = fitJacketTrack(gr, title || "", track, 132);
                gr.DrawString(fitted, track, palette.ink, x + 26.4, y, 135, line, DT_SINGLE);
            });
            if (more) gr.DrawString(tr("+{0} MORE", total - titles.length), small, palette.ink,
                left, top + rows * line, columns * colWidth, line, DT_CENTER_SINGLE);
        }
    } finally { img.ReleaseGraphics(gr); }
    keepJacketBitmap(key, { img, cover, palette, list });
}

function prepareJacketScan(a) {
    const cover = coverKey(a), key = jacketScanKey(cover), saved = jacketBacks.get(key);
    if (saved) { keepJacketBitmap(key, saved); return; }
    if (jacketNoScan.has(cover) || jacketScanPending.has(cover)) return;
    const handle = albumFirst(albumOf(a) || a);
    if (!handle) return;
    const request = {};
    jacketScanPending.set(cover, request);
    utils.GetAlbumArtAsyncV2(window.ID, handle, 1, false, false, false).then(result => {
        if (jacketScanPending.get(cover) !== request) return;
        if (!result || !result.image) { jacketNoScan.add(cover); return; }
        const size=384, img=d2d.CreateImage(size,size), gr=img.GetGraphics();
        try {
            const art=result.image;
            gr.DrawImage(art,0,0,size,size,0,0,art.Width,art.Height);
            drawJacketGrain(gr,size);
        } finally { img.ReleaseGraphics(gr); }
        keepJacketBitmap(key,{img,cover});
        if (VPLAYER.screen || jacketWantedBitmaps.has(key)) window.Repaint();
    }).catch(() => {}).finally(() => {
        if (jacketScanPending.get(cover) === request) jacketScanPending.delete(cover);
    });
}

const jacketScan = a => jacketBacks.get(jacketScanKey(coverKey(a)))?.img;
function jacketBack(a) {
    const scan = jacketScan(a);
    if (scan || a.no == null) return scan;
    prepareJacketScan(a);
    const key = jacketPrintKey(a), palette = jacketPalettes.get(coverKey(a))?.palette || JACKET_STOCK;
    if (jacketBacks.get(key)?.palette !== palette) prepareJacketPrint(a);
    return jacketBacks.get(key)?.img;
}

function queueJacketPalette(key) {
    const thumb = THUMBS.get(key), saved = jacketPalettes.get(key);
    if (thumb === undefined || (thumb === null && !saved) || (saved && saved.source === (thumb && thumb.source))) return;
    jacketPaletteQueue.add(key);
    if (!jacketPaletteTimer) jacketPaletteTimer = window.SetTimeout(updateJacketPalettes, 0);
}

function updateJacketPalettes() {
    jacketPaletteTimer = 0;
    const until = performance.now() + 4;
    let changed = false;
    for (const key of jacketPaletteQueue) {
        jacketPaletteQueue.delete(key);
        if (!jacketWantedPalette.has(key)) continue;
        const thumb = THUMBS.get(key);
        if (thumb === undefined) continue;
        let palette = JACKET_STOCK;
        if (thumb) {
            try { palette = sampleJacketPalette(thumb.img); }
            catch (e) { /* An unreadable thumbnail uses matte stock. */ }
        }
        jacketPalettes.set(key, { source: thumb && thumb.source, palette });
        changed = true;
        if (performance.now() >= until) break;
    }
    if (changed) window.Repaint();
    if (jacketPaletteQueue.size) jacketPaletteTimer = window.SetTimeout(updateJacketPalettes, 0);
}

function prepareCrateJackets(albums, nearby) {
    const inspected = AR.inspOn && curAlbum();
    if (inspected && !nearby.includes(inspected)) nearby = [inspected, ...nearby];
    jacketWantedPalette = new Set(albums.map(coverKey));
    if (inspected) jacketWantedPalette.add(coverKey(inspected));
    jacketWantedBitmaps = new Set(nearby.map(a => jacketScanKey(coverKey(a))));
    for (const a of nearby) prepareJacketScan(a);
    for (const key of jacketWantedPalette) queueJacketPalette(key);
}

function scheduleCrateJackets(albums, nearby) {
    if (jacketPrepareTimer) window.ClearTimeout(jacketPrepareTimer);
    jacketPrepareTimer = window.SetTimeout(() => {
        jacketPrepareTimer = 0;
        prepareCrateJackets(albums, nearby);
    }, 0);
}

LIB_LISTENERS.push((kind, key) => {
    if (kind === "cover" && jacketWantedPalette.has(key)) queueJacketPalette(key);
    if (kind !== "cover-reset") return;
    const reset = cover => key ? key.has(cover) : !cover.startsWith(ONL_KEY);
    for (const cover of jacketPalettes.keys()) if (reset(cover)) jacketPalettes.delete(cover);
    for (const cover of jacketNoScan) if (reset(cover)) jacketNoScan.delete(cover);
    for (const cover of jacketScanPending.keys()) if (reset(cover)) jacketScanPending.delete(cover);
    for (const [id, entry] of jacketBacks) if (reset(entry.cover)) jacketBacks.delete(id);
});

function crateLayers(items, cursor, lift) {
    let pile, previous, moving, upright;
    for (const it of items) {
        if (!it.pose || (it.isSel && lift)) continue;
        const phase = cursor - it.i;
        if (phase >= 1) { previous = pile; pile = it; }
        else if (phase > 0) { moving = it; it.moving = true; }
        else if (!upright) upright = it;
    }
    if (pile) pile.topBack = true;
    for (const pair of moving ? [[pile, moving], [moving, upright]] : [[previous, pile], [pile, upright]]) {
        const [a, b] = pair;
        if (!a || !b) continue;
        const [receiver, caster] = a.close < b.close ? pair : [b, a];
        (receiver.shadows ||= []).push(caster);
    }
}

// Project the casting sleeve's leading edge into the receiving face. The band stays inside that face.
function drawCrateContact(gr, it, caster, face, k, alpha, axes) {
    const q = it.pose.face, c = caster.pose.face;
    const dy = caster.y - it.y, dz = caster.z - it.z;
    const offset = axes.y.map((v, i) => dy * v + dz * axes.z[i]);
    const u = crateDelta(q[1], q[0]), v = crateDelta(q[3], q[0]), area = crateCross(u, v);
    if (Math.abs(area) < 1) return;
    const project = p => crateDelta([p[0] + offset[0], p[1] + offset[1]], q[0]);
    const left = project(c[0]), right = project(c[1]), foot = project(c[3]);
    const along = w => crateCross(u, w) / area, across = w => crateCross(w, v) / area;
    const top = along(left), bottom = along(foot), direction = Math.sign(top - bottom);
    if (top <= 0 || top >= 1 || Math.abs(top - bottom) < .002) return;
    const x0 = clamp(Math.min(across(left), across(right)), 0, 1);
    const x1 = clamp(Math.max(across(left), across(right)), 0, 1);
    if (x1 <= x0) return;
    const p = it.pose, s = caster.pose;
    const gap = Math.abs(dy * p.cos - dz * p.sin + s.height * (s.sin * p.cos - s.cos * p.sin));
    const strength = .16 * clamp(1 - gap / (CRATE_PITCH * 1.55), 0, 1) * alpha / 255;
    if (strength < .018) return;
    const span = Math.min(.11, 4.5 / (p.faceWidth * k));
    const at = (x, y) => [face[0][0] + x * u[0] * k + y * v[0] * k, face[0][1] + x * u[1] * k + y * v[1] * k];
    let start = top;
    for (let i = 1; i <= 3; i++) {
        const end = clamp(top + direction * span * i / 3, 0, 1);
        if (end === start) break;
        gr.FillPolygon(withAlpha(0xff140f0c, strength * (4 - i) / 3), 0,
            [...at(x0, start), ...at(x1, start), ...at(x1, end), ...at(x0, end)]);
        start = end;
    }
}

function drawCrateJacket(gr, it, sx, sy, k, view) {
    const m = view.array || vinylArray(), q = it.pose.face;
    const ox = sx - m.origin[0] * k, oy = sy - m.origin[1] * k;
    const screen = p => [ox + p[0] * k, oy + p[1] * k];
    const pts = q.map(screen);
    const {alpha,tint}=view;
    const plate={a:it.a,ox,oy,k,alpha,top:q[it.pose.back ? 0 : 1]};
    if (it.isSel && view.extracted) {
        view.jacket(it,pts,plate,screen(it.pose.center));
        return;
    }
    if (!alpha) return;
    const colors = jacketPalettes.get(coverKey(it.a))?.palette || JACKET_STOCK;
    const surface = color => withAlpha(mix(color, fadeBg(), tint), alpha / 255);
    const hit = { i: it.i, gi: it.gi, panels: [] };
    const faceWidth = it.pose.faceWidth * k;
    if (faceWidth > .025) {
        const detailed = !it.pose.back || it.topBack || it.moving;
        let art;
        if (detailed && faceWidth > .65) {
            art = it.pose.back ? jacketBack(it.a) :
                (it.isSel && view.art) || thumbOf(it.a)?.img || vinylImage(vinylAssets().fallback);
        }
        if (art) tintedCover(gr, it.pose.art, ox, oy, k, alpha, tint, art);
        else gr.FillPolygon(surface(detailed ? colors.base : colors.strip), 0, pts.flat());
        if (it.shadows && faceWidth > .65) for (const caster of it.shadows) drawCrateContact(gr, it, caster, pts, k, alpha,m.axes);
        hit.panels.push(pts);
    }
    for (const { quad, side, width } of it.pose.edges) {
        const edge = quad.map(screen);
        const color = side === 1 ? mix(colors.base, 0xffd7cab5, .28)
            : side === 0 ? mix(colors.base, 0xffe5d8bf, .14) : colors.strip;
        gr.FillPolygon(surface(color), 0, edge.flat());
        if (side === 1 && width * k >= 2.6) {
            const seam = [vinylMix(edge[0], edge[3], .37), vinylMix(edge[1], edge[2], .37),
                vinylMix(edge[1], edge[2], .63), vinylMix(edge[0], edge[3], .63)];
            gr.FillPolygon(surface(mix(colors.base, 0xff100d0a, .72)), 0, seam.flat());
        }
        hit.panels.push(edge);
    }
    view.hit(hit);
    view.jacket(it,pts,plate,screen(it.pose.center));
    if (view.outline?.(it.i)) for (const panel of hit.panels) gr.DrawPolygon(C.accent,dp(1.5),panel.flat());
}
function vinylRoomMeta(backdrop, room) {
    const adapt = s => ({ off:s.crop.slice(0,2), size:s.crop.slice(2), sprite:s });
    const levels = room.levels.filter(v => v.name !== room.selected).map(v => ({
        depth:v.depth, fit:v.fit, haze:adapt(v.layers.haze), layers:{
            side:adapt(v.layers.side), top:adapt(v.layers.top), front:adapt(v.layers.front)
        }
    }));
    const selected = room.levels.find(v => v.name === room.selected);
    return Object.assign({}, backdrop, {box:room.box, cover:room.cover,
        nodes:null, sealed:false, levels,
        sel:{depth:selected.depth, fit:selected.fit, cover:selected.cover, sprite:selected.layers.selected}});
}

const VPLAYER = { key:null, phase:"sleeve", pull:0, center:null, grip:null, since:0,
    yaw:0, turn:null, turnTarget:0,
    angle:0, spinAt:null, idle:Date.now(), screen:false, entered:0, lastPaint:0,
    auto:getSetting("vinylScreenAuto",true), albumTiming:null, dismissUp:false, previousView:null, trackAt:0,
    manual:false, fullscreen:false, controlsAt:0, zoom:Spring(0,12,.001), surface:getSetting("vinylScreenSurface","lagoon") };

function vinylLayout() {
    const m=vinylAssets(), aw=arrayW(), narrow=aw/H<.95;
    const base=m.deck.base.crop;
    const k=narrow ? Math.min(aw/1940,H/2340) : Math.min(aw/2880,H/1728);
    const x=narrow ? (aw-1840*k)/2 : (aw-2880*k)/2;
    const y=narrow ? H/2-1120*k : (H-1728*k)/2;
    const dx=narrow ? aw/2-(base[0]+base[2]/2)*k : x;
    const dy=narrow ? H/2+130*k-base[1]*k : y;
    return {x,y,k,dx,dy};
}
function vinylPoint(p,g,deck=false) {
    const k=deck ? g.deckK || g.k : g.k;
    return [(deck?g.dx:g.x)+p[0]*k,(deck?g.dy:g.y)+p[1]*k];
}
const vinylMix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
function vinylProgress(ms,s=VPLAYER) { return REDUCE_MOTION ? 1 : clamp((performance.now()-s.since)/ms,0,1); }
function vinylPhase(phase,s=VPLAYER) { s.phase=phase; s.since=performance.now(); }
function vinylReset() {
    VPLAYER.key=null; VPLAYER.grip=null; VPLAYER.pull=0; VPLAYER.center=null;
    VPLAYER.yaw=VPLAYER.turnTarget=0; VPLAYER.turn=null; vinylPhase("sleeve");
    if (!VPLAYER.screen) SPIN.cue=null;
}
function vinylSync() {
    const a=curAlbum();
    if (!a) return;
    if (VPLAYER.key!==a.key) {
        vinylReset(); VPLAYER.key=a.key;
        if (AR.inspOn) requestVisibleThumbs();
    }
    if (VPLAYER.phase==="sleeve" && itemPlaying(a)) vinylPhase("playing");
}
function vinylArt(a) {
    if (!a) return null;
    const c=cover(albumFirst(a),()=>window.Repaint()), t=thumbOf(a);
    return c && c.img || t && t.img || null;
}
function vinylLabel(art) {
    const mask=vinylImage(vinylAssets().label);
    if (!art) return mask;
    const cached=vinylLabels.get(art);
    if (cached) {
        vinylLabels.delete(art);
        vinylLabels.set(art,cached);
        return cached;
    }
    const w=mask.Width,h=mask.Height, side=Math.min(art.Width,art.Height);
    const square=d2d.CreateImage(w,h), sg=square.GetGraphics();
    sg.DrawImage(art,0,0,w,h,(art.Width-side)/2,(art.Height-side)/2,side,side);
    square.ReleaseGraphics(sg);
    const effect=d2d.Effect(FX_ALPHA_MASK);
    effect.SetInput(0,square); effect.SetInput(1,mask);
    const result=d2d.CreateImage(w,h), g=result.GetGraphics();
    g.DrawEffect(effect,0,0,0,0,w,h); result.ReleaseGraphics(g);
    if (vinylLabels.size>=2) vinylLabels.delete(vinylLabels.keys().next().value);
    vinylLabels.set(art,result);
    return result;
}
const vinylLabels=new Map();
function vinylSpin() {
    const now=performance.now();
    const period = vinylAssets().animation.spinPeriodMs * 2;
    if (VPLAYER.spinAt!==null) VPLAYER.angle=(VPLAYER.angle+(now-VPLAYER.spinAt)*2*Math.PI/period)%(2*Math.PI);
    VPLAYER.spinAt=!SPIN.cue && fb.IsPlaying && !fb.IsPaused ? now : null;
    return VPLAYER.angle;
}
function vinylRecord(gr,sample,center,k,art,angle,alpha=255) {
    const ox=center[0]-sample.center[0]*k, oy=center[1]-sample.center[1]*k;
    vinylBlit(gr,sample.surface,ox,oy,k,alpha);
    vinylProjectedLabel(gr,sample.labelQuad,sample.labelAxes.center,ox,oy,k,art,angle,alpha);
}
function vinylProjectedLabel(gr,q,c,ox,oy,k,art,angle,alpha) {
    const cs=Math.cos(angle),sn=Math.sin(angle);
    const u=q[1].map((n,i)=>(n-q[0][i])/2), v=q[3].map((n,i)=>(n-q[0][i])/2);
    const rotated=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>c.map((n,i)=>n+(x*cs-y*sn)*u[i]+(x*sn+y*cs)*v[i]));
    quadImage(gr,vinylLabel(art),rotated,ox,oy,k,alpha);
}
// Fit neighbouring renders to the same projected record plane, including the printed label.
function vinylTilt(gr,t,center,k,art,alpha,seated,seatedScale=1) {
    const frames=vinylAssets().transfer, index=t*(frames.length-1), lo=Math.floor(index);
    const at=i=>i===frames.length-1 && seated ? seated : frames[i];
    const a=at(lo), b=at(Math.min(lo+1,frames.length-1)), f=index-lo;
    const offset=(pt,c)=>pt.map((v,i)=>(v-c[i])*(c===seated?.center ? seatedScale : 1));
    const axis=(s,key)=>offset(s.discAxes[key],s.center);
    const u=vinylMix(axis(a,"x"),axis(b,"x"),f), v=vinylMix(axis(a,"y"),axis(b,"y"),f);
    function surface(s,opacity) {
        const U=axis(s,"x"),V=axis(s,"y"), det=U[0]*V[1]-U[1]*V[0];
        const [x,y,w,h]=s.surface.crop;
        const q=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(pt=>{
            const [dx,dy]=offset(pt,s.center), ux=(dx*V[1]-dy*V[0])/det, vy=(U[0]*dy-U[1]*dx)/det;
            return u.map((n,i)=>ux*n+vy*v[i]);
        });
        quadImage(gr,vinylImage(s.surface),q,center[0],center[1],k,opacity);
    }
    surface(a,alpha);
    if (f>.001) surface(b,Math.round(alpha*f));
    const q=a.labelQuad.map((pt,i)=>vinylMix(offset(pt,a.center),offset(b.labelQuad[i],b.center),f));
    const c=vinylMix(offset(a.labelAxes.center,a.center),offset(b.labelAxes.center,b.center),f);
    vinylProjectedLabel(gr,q,c,center[0],center[1],k,art,0,alpha);
}
function vinylArm(gr,g,pose,alpha) {
    const d=g.hardware || vinylAssets().deck;
    if (!["groove","hover-groove","lower-groove"].includes(pose)) {
        const arm=d.arm.find(a=>a.name===pose);
        if (VPLAYER.screen) spinArmLine(arm,g);
        vinylBlit(gr,arm.sprite,g.dx,g.dy,g.k,alpha);
        return;
    }
    const frame=pose==="hover-groove" ? "above" : pose==="lower-groove" ? "lower" : "contact";
    const start=d.arm.find(a=>a.name===frame), end=d.arm.find(a=>a.name==="sweep-end");
    const timing=SPIN.cue ? SPIN.cue.timing : VPLAYER.albumTiming, duration=timing ? timing.total : fb.PlaybackLength;
    const frac=duration>0 ? clamp(((timing ? timing.before : 0)+(SPIN.cue ? 0 : fb.PlaybackTime))/duration,0,1) : 0;
    const delta=(end.yawDeg-start.yawDeg)*frac*Math.PI/180, cs=Math.cos(delta),sn=Math.sin(delta);
    const u=d.rimAxes.X.map((x,i)=>x-d.seat[i]),v=d.rimAxes.Y.map((x,i)=>x-d.seat[i]);
    const det=u[0]*v[1]-u[1]*v[0],p=start.pivot;
    const rotate=([x,y])=>{
        x-=p[0]; y-=p[1];
        const a=(x*v[1]-y*v[0])/det,b=(u[0]*y-u[1]*x)/det;
        return p.map((c,i)=>c+u[i]*(a*cs-b*sn)+v[i]*(a*sn+b*cs));
    };
    if (VPLAYER.screen) spinArmLine(start,g,rotate);
    const [x,y,w,h]=start.sprite.crop;
    quadImage(gr,vinylImage(start.sprite),[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(rotate),g.dx,g.dy,g.k,alpha);
}
function vinylAlbumTiming() { VPLAYER.albumTiming=vinylTimingFor(fb.GetNowPlaying()); }
function vinylTimingFor(h) {
    if (!h) return null;
    const a=LIB.albumMap.get(albumKey(h)), list=a && albumHandles(a);
    if (!list) return;
    let total=0,before=null;
    for (let i=0;i<list.Count;i++) {
        if (sameTrack(list[i],h)) before=total;
        total+=Math.max(0,list[i].Length || 0);
    }
    if (before!==null && total>0) return {before,total};
    return null;
}
function vinylDeck(gr,g,art,loaded,arm,alpha=255,shadow=0) {
    const m=vinylAssets(),d=g.hardware || m.deck;
    vinylBlit(gr,d.base,g.dx,g.dy,g.k,alpha);
    if (loaded || shadow) vinylBlit(gr,d.shadow,g.dx,g.dy,g.k,Math.round(alpha*(loaded?1:shadow)));
    if (loaded) vinylRecord(gr,d.record || m.transfer[m.transfer.length-1],vinylPoint(d.seat,g,true),g.k,art,vinylSpin(),alpha);
    vinylBlit(gr,d.spindle,g.dx,g.dy,g.k,alpha);
    vinylArm(gr,g,arm,alpha);
}
// Use the physical spine and mouth as the artwork boundaries in every pose.
// Coordinates on the jacket run from 0 to 1, with the opening at x = 1.
function inspectionPose(j, yaw) {
    const left = vinylMix(j.spine[0], j.spine[1], .5), right = j.opening[0];
    const width = right[0] - left[0], height = j.opening[1][1] - right[1];
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const across = [width * cs, (right[1] - left[1] + width * .5 * sn) * cs];
    const center = j.center, back = cs < 0, depth = width * JACKET_THICKNESS * sn / 2;
    const point = (u, v) => [center[0] + (u - .5) * across[0],
        center[1] + (u - .5) * across[1] + (v - .5) * height];
    const corner = (u, v, near) => {
        const p = point(u, v);
        p[0] += (near !== back ? -1 : 1) * depth;
        return p;
    };
    const l = back ? 1 : 0, r = 1 - l;
    const face = [corner(l,0,true), corner(r,0,true), corner(r,1,true), corner(l,1,true)];
    const edgeU = depth * (back ? -1 : 1) >= 0 ? r : l;
    const edge = [corner(edgeU,0,true), corner(edgeU,0,false), corner(edgeU,1,false), corner(edgeU,1,true)];
    const v = across[1] * depth >= 0 ? 0 : 1;
    const fold = [corner(l,v,true), corner(r,v,true), corner(r,v,false), corner(l,v,false)];
    return { point, face, edge, fold, back, faceWidth: Math.abs(across[0]), edgeWidth: 2 * Math.abs(depth) };
}

function paintInspectionJacket(gr, a, art, pose, g, opacity, peek) {
    if (opacity <= 0) return;
    const m = vinylAssets(), colors = jacketPalettes.get(coverKey(a))?.palette || JACKET_STOCK;
    if (peek > 0 && pose.faceWidth * g.k > .25) {
        // Only the exposed segment travels with the jacket. This also keeps the
        // record from showing through the artwork during the Room fade.
        const sample = m.transfer[0], [x,y,w,h] = sample.surface.crop;
        const mouth = m.jacket.opening[0][0], width = 2 * (mouth - m.jacket.center[0]);
        const height = m.jacket.opening[1][1] - m.jacket.opening[0][1];
        const rim = vinylImage(sample.surface);
        const cut = mouth + sample.center[0] - lerp(m.jacket.center[0], m.pull.rest[0], peek) - x;
        if (cut < w) {
            const top = .5 + (y - sample.center[1]) / height, bottom = top + h / height;
            const end = 1 + (w - cut) / width;
            const q = [pose.point(1,top), pose.point(end,top), pose.point(end,bottom), pose.point(1,bottom)];
            quadImage(gr, rim, q, g.x, g.y, g.k, opacity, [cut,0,w-cut,h]);
        }
    }
    if (pose.edgeWidth * g.k > .01) {
        gr.FillPolygon(withAlpha(colors.strip, opacity/255), 0, quadPts(pose.edge, g.x,g.y,g.k));
        gr.FillPolygon(withAlpha(colors.strip, opacity/255), 0, quadPts(pose.fold, g.x,g.y,g.k));
    }
    if (pose.faceWidth * g.k < .1) return;
    const img = pose.back ? jacketBack(a) : art || vinylImage(m.fallback);
    if (img) quadImage(gr, img, pose.face, g.x,g.y,g.k,opacity);
    else gr.FillPolygon(withAlpha(colors.base, opacity/255), 0, quadPts(pose.face,g.x,g.y,g.k));
}

function vinylInspection(gr,e,fade) {
    const a=curAlbum(); if (!a) return;
    vinylSync();
    const m=vinylAssets(),aw=arrayW(), g=vinylLayout(), s=VPLAYER, art=vinylArt(a), S=swapState();
    const opacity=Math.round(255*S.a*fade);
    gr.FillSolidRect(0,0,aw,H,withAlpha(fadeBg(),.94*fade*e));
    g.x+=S.dx;
    const phase=s.phase, loaded=phase==="ready" || phase==="playing";
    const arm=loaded ? (SPIN.cue || fb.IsPaused ? "hover-groove" : "groove") : "park";
    const transfer=phase==="settle" ? vinylProgress(m.animation.transferDurationMs) : 0;
    vinylDeck(gr,g,art,loaded && e===1,arm,Math.round(opacity*e),transfer*.8);
    if (e<1) {
        const startWidth = vinylArray().cover[1][0] - vinylArray().cover[0][0];
        const pose=vinylInspectionFrame(e,s.yaw,arK()*startWidth,AR.from || [aw*.5,H*.5],g);
        paintInspectionJacket(gr,a,art,pose.jacket,pose.layout,opacity,loaded ? 0 : clamp((e-.7)/.3,0,1));
        return;
    }
    const pose=drawVinylSleeve(gr,a,art,g,s,opacity,loaded);
    const text=phase==="carry" ? "Drop on the platter" : phase==="sleeve" && !pose.back
        ? "Drag the sleeve to turn it  \u00b7  Pull the rim to cue" : phase==="ready" ? "Click the deck to lower the needle" : loaded || phase==="sleeve" ? "Drag the sleeve to turn it" : "";
    if (text) gr.DrawText(text,font(12,500),C.fg,0,H-dp(80),aw,dp(24),DT_CENTER_SINGLE);
    const bw=dp(148), bx=(aw-bw)/2, by=H-dp(45);
    box(gr,bx,by,bw,dp(27),C["line-dim"]);
    gr.DrawText(tr("RETURN TO ARCHIVE"),font(10,600),C.fg,bx,by,bw,dp(27),DT_CENTER_SINGLE);
    hits.add("ar-return",bx,by,bw,dp(27));
}
function vinylInspectionFrame(e,yaw,startWidth,from,g) {
    const m=vinylAssets(), j=m.inspect[Math.round(e*(m.inspect.length-1))], end=m.inspect[m.inspect.length-1];
    const width=q=>q[1][0]-q[0][0];
    const k=lerp(startWidth/width(m.inspect[0].cover),g.k*width(m.jacket.cover)/width(end.cover),e);
    const c=vinylMix(from,vinylPoint(m.jacket.center,g),e);
    return {jacket:inspectionPose(j,yaw*e),layout:{x:c[0]-j.center[0]*k,y:c[1]-j.center[1]*k,k}};
}
function drawVinylSleeve(gr,a,art,g,s,opacity,loaded=false,drawJacket=true) {
    const m=vinylAssets(), phase=s.phase;
    if (!loaded && phase!=="sleeve") {
        const free=m.transfer[0], rest=vinylPoint(m.pull.rest,g);
        let center=vinylMix(rest,vinylPoint(m.pull.free,g),s.pull);
        if (s.center) center=vinylPoint(s.center,g);
        if (phase==="return") {
            const progress=vinylProgress(300,s), lip=vinylPoint(m.pull.free,g);
            center=s.pull<1 ? vinylMix(center,rest,progress) : progress<.4 ? vinylMix(center,lip,progress/.4) : vinylMix(lip,rest,(progress-.4)/.6);
        }
        if (phase==="settle") {
            const transfer=vinylProgress(m.animation.transferDurationMs,s);
            center=vinylMix(center,vinylPoint((g.hardware || m.deck).seat,g,true),transfer);
            center[1]-=Math.sin(transfer*Math.PI)*70*g.k;
            vinylTilt(gr,transfer,center,g.k,art,opacity,g.hardware?.record,(g.deckK || g.k)/g.k);
        } else vinylRecord(gr,free,center,g.k,art,0,opacity);
    }
    const pose = inspectionPose(m.jacket,s.yaw);
    if (drawJacket) paintInspectionJacket(gr,a,art,pose,g,opacity,phase==="sleeve" ? 1 : 0);
    return pose;
}
function vinylInteractive() {
    return STATE.view==="archive" && !STATE.mini && !AF.open && AR.layout!=="grid" && AR.inspOn && AR.insp>=2 && !!vinylAssets();
}
function vinylTarget(x,y) {
    if (!vinylInteractive() || SWAP.phase || x>=arrayW()) return null;
    const control = hits.at(x,y)?.id;
    if (control === "ar-return" || control === "ar-info-toggle") return null;
    const s=VPLAYER;
    if (!["sleeve","ready","playing"].includes(s.phase)) return null;
    const m=vinylAssets(), g=vinylLayout(), p=[(x-g.x)/g.k,(y-g.y)/g.k];
    if (s.phase==="ready" && SPIN.cue && inQuad(x,y,deckBounds(g))) return "deck";
    const pose=inspectionPose(m.jacket,s.yaw);
    if ([pose.face,pose.edge,pose.fold].some(q=>inQuad(...p,q))) return "jacket";
    if (s.phase==="sleeve" && Math.cos(s.yaw)>.999999 && s.yaw===s.turnTarget && inQuad(...p,m.pull.rimHit)) return "rim";
    return null;
}
function vinylTurnStart(s,x,span) {
    s.turn={x,yaw:s.yaw,original:s.turnTarget,span,moved:false};
}
function vinylTurnMove(s,x) {
    const turn=s.turn, dx=x-turn.x;
    if (Math.abs(dx)>=dp(4)) turn.moved=true;
    if (turn.moved) s.yaw=turn.yaw+dx*Math.PI/Math.max(dp(24),turn.span*.65);
    window.Repaint();
}
function vinylTurnUpdate(s,dt) {
    if (s.turn || s.yaw===s.turnTarget) return false;
    const delta=s.turnTarget-s.yaw;
    s.yaw=REDUCE_MOTION || Math.abs(delta)<.003 ? s.turnTarget : s.yaw+delta*(1-Math.exp(-18*dt));
    return s.yaw!==s.turnTarget;
}
function vinylDown(x,y,s=VPLAYER,g,target=vinylTarget(x,y)) {
    if (!target) return false;
    g ||= vinylLayout();
    const m=vinylAssets();
    AR.lastClick=null;
    if (target==="deck") { vinylEnterScreen(true); s.dismissUp=true; return true; }
    if (target==="jacket") {
        vinylTurnStart(s,x,2*(m.jacket.opening[0][0]-m.jacket.center[0])*g.k);
        return true;
    }
    const p=[(x-g.x)/g.k,(y-g.y)/g.k];
    s.grip=p.map((v,i)=>v-m.pull.rest[i]); s.center=m.pull.rest.slice();
    vinylPhase("pull",s); return true;
}
function vinylMove(x,y,s=VPLAYER,g=vinylLayout()) {
    if (s.turn) { vinylTurnMove(s,x); return; }
    const m=vinylAssets(), p=[(x-g.x)/g.k-s.grip[0],(y-g.y)/g.k-s.grip[1]];
    if (s.phase==="pull") {
        const d=m.pull.direction,r=m.pull.rest;
        s.pull=clamp(((p[0]-r[0])*d[0]+(p[1]-r[1])*d[1])/(d[0]*d[0]+d[1]*d[1]),0,1);
        s.center=vinylMix(r,m.pull.free,s.pull);
        if (s.pull>=1) {
            s.center=p;   // Keep the original grip even when a mouse event crosses the lip in one step.
            vinylPhase("carry",s);
        }
    } else s.center=p;
    window.Repaint();
}
function vinylRelease(cancel,s=VPLAYER,g=vinylLayout()) {
    const turn=s.turn;
    if (turn) {
        s.turn=null;
        s.turnTarget=cancel ? turn.original : turn.moved ? Math.round(s.yaw/Math.PI)*Math.PI : turn.original+Math.PI;
        clock.wake();
        return;
    }
    const p=vinylPoint(s.center,g);
    const inside=!cancel && s.phase==="carry" && vinylOverPlatter(p[0],p[1],g);
    s.grip=null; vinylPhase(inside ? "settle" : "return",s); clock.wake();
}
function vinylOverPlatter(px,py,g) {
    const e=(g.hardware || vinylAssets().deck).dropEllipse;
    const k=g.deckK || g.k;
    const x=(px-g.dx)/k-e.center[0], y=(py-g.dy)/k-e.center[1];
    const u=e.x.map((v,i)=>v-e.center[i]),v=e.y.map((n,i)=>n-e.center[i]),det=u[0]*v[1]-u[1]*v[0];
    return Math.hypot((x*v[1]-y*v[0])/det,(u[0]*y-u[1]*x)/det)<=1;
}
function vinylUpdate(dt) {
    const s=VPLAYER;
    if (!vinylInteractive()) {
        if (!AR.insp && s.key!==null) vinylReset();
        if (s.grip || s.turn) { s.dismissUp=true; vinylRelease(true); }
        return false;
    }
    if (SWAP.phase && (s.grip || s.turn)) { s.dismissUp=true; vinylRelease(true); }
    vinylSync();
    const moving=vinylUpdateSleeve(s,dt,()=>{
        if (!spinCueAlbum(curAlbum())) return false;
        vinylPhase("ready");
        vinylEnterScreen(true);
        return true;
    });
    if (s.phase==="playing" && !itemPlaying(curAlbum()) && performance.now()-s.since>1500) vinylReset();
    return s.screen || moving || (s.phase==="playing" && (!fb.IsPaused || !fb.IsPlaying));
}
function vinylUpdateSleeve(s,dt,cue) {
    const turning=vinylTurnUpdate(s,dt);
    if (s.phase==="return" && vinylProgress(300,s)>=1) { s.center=null; s.pull=0; vinylPhase("sleeve",s); }
    if (s.phase==="settle" && vinylProgress(vinylAssets().animation.transferDurationMs,s)>=1 && !cue()) vinylPhase("sleeve",s);
    return turning || s.phase==="return" || s.phase==="settle";
}
function vinylWakeScreen() {
    const s=VPLAYER; s.idle=Date.now();
    if (!s.screen) return false;
    if (s.fullscreen) vinylFullscreen(false);
    spinLeave();
    s.screen=false;
    vinylWood=undefined;
    const previous=s.previousView; s.previousView=null;
    if (previous && previous!=="archive") send("view",previous);
    else if (STATE.view==="archive") requestVisibleThumbs();
    clock.wake(); window.Repaint(); return true;
}
function vinylEnterScreen(manual) {
    if (!vinylAssets() || (!manual && !fb.IsPlaying && !SPIN.cue) || STATE.mini || VPLAYER.screen) return;
    if (manual && STATE.view!=="archive") { VPLAYER.previousView=STATE.view; send("view","archive"); }
    immersionEnter(); spinRefreshQueue(); vinylAlbumTiming(); VPLAYER.screen=true; VPLAYER.manual=manual;
    VPLAYER.controlsAt=VPLAYER.entered=performance.now(); clock.wake(); window.Repaint();
}
onMessage("vinyl-screen",()=>{ if (VPLAYER.screen) vinylWakeScreen(); else vinylEnterScreen(true); });
onMessage("immersion",()=>{
    if (VPLAYER.screen && !VPLAYER.manual) { VPLAYER.manual=true; window.Repaint(); }
    else if (VPLAYER.screen) vinylWakeScreen();
    else vinylEnterScreen(true);
});
function on_playback_time() {
    if (VPLAYER.auto && STATE.view==="archive" && AR.layout!=="grid" && !AF.open && !STATE.queueOpen && !STATE.mini && !fb.IsPaused &&
        !VPLAYER.grip && !VPLAYER.turn && !archiveQueueSwipe && !SIDE_DRAG && !AR.rulerDrag && Date.now()-VPLAYER.idle>=30000) vinylEnterScreen(false);
}
function vinylFullscreen(on) {
    VPLAYER.fullscreen=on;
    VPLAYER.controlsAt=performance.now();
    send("turntable-fullscreen",on);
    clock.wake(); window.Repaint();
}
function vinylZoom(step) {
    VPLAYER.zoom.to=clamp(VPLAYER.zoom.to+step*.125,0,1);
    clock.wake();
}
function vinylSurface(surface) {
    if (!ROOM_FINISHES.some(([key])=>key===surface)) return;
    VPLAYER.surface=surface;
    IMMERSION.material=null; IMMERSION.materialKey="";
    setSetting("vinylScreenSurface",surface);
    window.Repaint();
}
function vinylScreenMenu(x,y) {
    const m=window.CreatePopupMenu();
    ROOM_FINISHES.forEach(([key,label],i)=>m.AppendMenuItem(VPLAYER.surface===key ? 8 : 0,10+i,label));
    m.AppendMenuSeparator();
    m.AppendMenuItem(0,3,VPLAYER.fullscreen ? "Exit fullscreen" : "Fullscreen");
    m.AppendMenuItem(0,4,"Return to player");
    const id=m.TrackPopupMenu(x,y);
    if (id>=10 && ROOM_FINISHES[id-10]) vinylSurface(ROOM_FINISHES[id-10][0]);
    if (id===3) vinylFullscreen(!VPLAYER.fullscreen);
    if (id===4) vinylWakeScreen();
}

// Project an LP-sized square on the same tabletop plane as the calibrated platter.
const spinningScenes=new WeakMap();
let vinylWood;
function vinylScene(d) {
    if (spinningScenes.has(d)) return spinningScenes.get(d);
    const [x,y,w,h]=d.base.crop;
    const u=d.rimAxes.X.map((v,i)=>v-d.seat[i]), v=d.rimAxes.Y.map((n,i)=>n-d.seat[i]);
    const angle=-.20, cs=Math.cos(angle), sn=Math.sin(angle);
    const shape=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>
        u.map((n,i)=>1.055*((a*cs-b*sn)*n+(a*sn+b*cs)*v[i])));
    const right=x-w*.045, center=[right-Math.max(...shape.map(p=>p[0])),y+h*.61];
    const sleeve=shape.map(p=>p.map((n,i)=>n+center[i]));
    const scene={sleeve,center,right,left:Math.min(...sleeve.map(p=>p[0]))};
    spinningScenes.set(d,scene);
    return scene;
}
function vinylCamera() {
    const {camera,focus,depth}=IMMERSION;
    const [x,y,w,h]=vinylAssets().deck.base.crop;
    const compact=spinCompact(), travel=clamp(camera.x,0,1);
    const wide=Math.min(W*(compact ? .52 : .33)/w,H*(compact ? .35 : .50)/h);
    const entry=REDUCE_MOTION ? 1 : easeOutCubic(clamp((performance.now()-VPLAYER.entered)/480,0,1));
    const rest=.8*wide*(1+.09*VPLAYER.zoom.x)*lerp(.96,1,entry);
    const rack=rest*1.18;
    const k=lerp(rest,rack,travel);
    const rackArt=vinylArray(), selected=cratePose(0,0,0).center;
    const rackCenter=selected.map((p,i)=>(p-rackArt.origin[i]+depth.x*rackArt.axes.y[i])*ROOM_CRATE_SCALE);
    const cx=lerp(compact ? x+w*.20 : x+w*.43,immersionCrateX(focus.x)+rackCenter[0],travel);
    const cy=lerp(y+h,ROOM_CRATE_Y+rackCenter[1],travel);
    return {k,dx:W*lerp(compact ? .50 : .51,compact ? .50 : .45,travel)-cx*k,
        dy:H*lerp(.84,.445,travel)-cy*k,travel,wide};
}
// Both Blender cameras share azimuth and orthographic focal length.
// Recover the elevation from the projected platter circle. Depth and height
// have different projection factors, including for an LP partway through a flip.
const roomProjections=new WeakMap();
function roomProjection(hardware,reference) {
    if (roomProjections.has(hardware)) return roomProjections.get(hardware);
    function calibration(d) {
        const x=crateDelta(d.rimAxes.X,d.seat), y=crateDelta(d.rimAxes.Y,d.seat);
        const radius=Math.hypot(x[0],y[0]), sine=Math.hypot(x[1],y[1])/radius;
        const cosine=Math.sqrt(1-sine*sine);
        // The spindle seat and soles are 90 mm apart in the authoring scene.
        return {sine,cosine,floor:[d.seat[0],d.seat[1]+radius*(.090/.150)*cosine]};
    }
    const ref=calibration(reference), cam=calibration(hardware);
    const depth=cam.sine/ref.sine, height=cam.cosine/ref.cosine;
    const source=vinylArray(), axes=source.axes, origin=source.origin;
    const floorPoint=p=>[p[0],p[1]*depth];
    const projectCover=(p,i)=>{
        const foot=source.cover[i===0 ? 3 : i===1 ? 2 : i];
        return [p[0],origin[1]+(foot[1]-origin[1])*depth+(p[1]-foot[1])*height];
    };
    const array={...source,axes:{x:floorPoint(axes.x),y:floorPoint(axes.y),z:[0,axes.z[1]*height]},
        cover:source.cover.map(projectCover)};
    const original=vinylScene(reference);
    const project=p=>[cam.floor[0]+p[0]-ref.floor[0],cam.floor[1]+(p[1]-ref.floor[1])*depth];
    // Move the deck and its neighbouring jacket together along the room floor.
    const u=crateDelta(hardware.rimAxes.X,hardware.seat), v=crateDelta(hardware.rimAxes.Y,hardware.seat);
    const shift=u.map((n,i)=>(-.25*.438*n-.56*.351*v[i])/.15);
    // Slide the jacket a quarter of its own depth toward the racks.
    const back=.25*(2*1.055);
    const sleevePoint=p=>project(p).map((n,i)=>n+back*v[i]);
    const sleeve=original.sleeve.map(sleevePoint);
    const scene={center:sleevePoint(original.center),sleeve,left:Math.min(...sleeve.map(p=>p[0]))};
    const result={depth,height,array,scene,shift,refFloor:ref.floor,floor:cam.floor};
    roomProjections.set(hardware,result);
    return result;
}
function immersionDeckLayout(camera) {
    const hardware=spinningHardware(), reference=spinningPresets()?.inclined || hardware;
    const projection=roomProjection(hardware,reference);
    const [x,y,w,h]=reference.base.crop, original=vinylScene(reference);
    const compact=spinCompact(), margin=dp(12);
    const [oldX,oldY,oldW,oldH]=vinylAssets().deck.base.crop;
    const span=x+w-original.left;
    const rest=Math.min((W-2*margin)/span,H*(compact ? .42 : .49)/h,W*.59/w);
    const baseK=rest*camera.k/camera.wide;
    const targetX=clamp(W*.55-span*rest/2,margin,Math.max(margin,W-margin-span*rest));
    const screenPivot=W*(compact ? .50 : .51);
    const refX=camera.dx+(oldX+oldW*(compact ? .20 : .43))*camera.k+
        (targetX-original.left*rest-screenPivot)*camera.k/camera.wide;
    const refY=camera.dy+(oldY+oldH)*camera.k-(y+h)*baseK;
    const refFloorY=refY+projection.refFloor[1]*baseK;
    // Frame the same room from above by fitting its increased projected depth.
    const fit=Math.min(1,1/projection.depth);
    const k=baseK*fit, refFloorX=refX+projection.refFloor[0]*baseK;
    const focusX=W*(compact ? .50 : .45);
    const floorX=refFloorX+(focusX-refFloorX)*(1-fit)*camera.travel;
    const focusY=H*.445;
    let floorY=refFloorY;
    if (camera.travel) {
        const selected=cratePose(0,0,0).center;
        const top=cratePose(0,0,0,projection.array).center;
        const origin=vinylArray().origin;
        const correction=(top[1]-origin[1]-(selected[1]-origin[1])*projection.depth)*camera.k*ROOM_CRATE_SCALE*fit;
        floorY+=camera.travel*((focusY-refFloorY)*(1-projection.depth*fit)-correction);
    }
    const dx=floorX-projection.floor[0]*k, dy=floorY-projection.floor[1]*k;
    const screenX=n=>floorX+(n-refFloorX)*fit;
    const screenY=n=>floorY+(n-refFloorY)*projection.depth*fit;
    const room={...camera,dx:screenX(camera.dx),dy:screenY(camera.dy),k:camera.k*fit,
        depthScale:projection.depth,heightScale:projection.height,array:projection.array};
    // Enlarge around the spindle so the room framing stays anchored to the racks.
    const deckK=k*1.20;
    const forward=hardware===spinningPresets()?.front ? .24/.15 : 0;
    const origin=hardware.seat.map((v,i)=>(k-deckK)*v+k*(projection.shift[i]-forward*(hardware.rimAxes.Y[i]-v)));
    const deckX=dx+origin[0], deckY=dy+origin[1];
    const [bx,by,bw,bh]=hardware.base.crop;
    const bottom=Math.max(by+bh,...projection.scene.sleeve.map(p=>p[1]));
    // Fit once at the resting camera pose. Carry that floor offset through
    // the room transform so a moving camera cannot slide the props independently.
    const homeK=.8*rest*fit, homeDeckK=homeK*1.20;
    const homeX=screenPivot+.8*(targetX-original.left*rest-screenPivot)
        +.8*rest*projection.refFloor[0]-homeK*projection.floor[0]+origin[0]*homeK/k;
    const homeY=H*.84+.8*rest*(projection.refFloor[1]-y-h)-homeK*projection.floor[1]+origin[1]*homeK/k;
    const correctionX=clamp(homeX,margin-projection.scene.left*homeDeckK,W-margin-(bx+bw)*homeDeckK)-homeX;
    const correctionY=Math.min(0,H-margin-bottom*homeDeckK-homeY);
    return {k:deckK,dx:deckX+correctionX*k/homeK,dy:deckY+correctionY*k/homeK,
        screenK:deckK,hardware,scene:projection.scene,room};
}
let roomPlaster;
function vinylWall(gr,g) {
    // An upright wall at the back of the visible browsing bay in room coordinates.
    const axes=(g.array || vinylArray()).axes;
    const seam=Math.round(g.dy+(ROOM_CRATE_Y*(g.depthScale || 1)+6*axes.y[1]*ROOM_CRATE_SCALE)*g.k);
    if (seam<=0) return;
    const end=Math.min(H,seam);
    const path=VINYL_DIR+"room-deck\\plaster.png";
    if (roomPlaster===undefined) roomPlaster=utils.IsFile(path) ? d2d.Image(path) : null;
    const wall=IMMERSION.wallFinish==="plaster" ? roomPlaster : finishImage(IMMERSION.wallFinish) || roomPlaster;
    gr.FillSolidRect(0,0,W,end,0xff85817a);
    if (wall) {
        const w=2*Math.max(100,860*g.k), h=2*Math.max(100,816*g.k*(g.heightScale || 1));
        gr.PushClip(0,0,W,end);
        for (let row=Math.floor(-seam/h);row<0 && seam+row*h<end;row++) {
            for (let col=Math.floor(-g.dx/w);g.dx+col*w<W;col++) {
                const x=g.dx+(col+(col&1))*w, y=seam+(row+(row&1))*h;
                const u=(col&1 ? -1 : 1)*w, v=(row&1 ? -1 : 1)*h;
                quadImage(gr,wall,[[x,y],[x+u,y],[x+u,y+v],[x,y+v]],0,0,1);
            }
        }
        gr.PopClip();
    }
    if (seam<H) for (let i=0;i<4;i++)
        gr.FillSolidRect(0,seam+i*dp(3),W,dp(3),withAlpha(0xff241e1a,.20-i*.043));
}
function vinylTable(gr,g) {
    gr.FillSolidRect(0,0,W,H,0xff16191a);
    if (VPLAYER.surface==="plain") return;
    const wood=VPLAYER.surface==="wood";
    let img;
    if (wood) img=vinylWoodPlateCached();
    else if (!STANDARD_FINISHES.some(([key])=>key===VPLAYER.surface)) img=finishImage(VPLAYER.surface);
    else {
        if (IMMERSION.materialKey!==VPLAYER.surface) {
            const path=VINYL_DIR+"stage\\"+VPLAYER.surface+".jpg";
            IMMERSION.material=utils.IsFile(path) ? d2d.Image(path) : null;
            IMMERSION.materialKey=VPLAYER.surface;
        }
        img=IMMERSION.material;
    }
    if (!img) return;
    // Marble has eight finer repeats baked into each seamless tile. Mirror the wood at its joins.
    const width=wood ? 5400 : 600;
    const imported=!STANDARD_FINISHES.some(([key])=>key===VPLAYER.surface);
    const w=6*width*g.k, h=w*img.Height/img.Width*(imported ? .56 : 1)*(g.depthScale || 1);
    const dx=g.dx-740*g.k, dy=g.dy-650*g.k*(g.depthScale || 1);
    for (let row=Math.floor(-dy/h);dy+row*h<H;row++) {
        for (let col=Math.floor(-dx/w);dx+col*w<W;col++) {
            const left=dx+col*w, top=dy+row*h;
            if (!wood) {
                gr.DrawImage(img,left,top,w,h,0,0,img.Width,img.Height);
                continue;
            }
            const x=col%2 ? left+w : left, y=row%2 ? top+h : top;
            const u=col%2 ? -w : w, v=row%2 ? -h : h;
            quadImage(gr,img,[[x,y],[x+u,y],[x+u,y+v],[x,y+v]],0,0,1);
        }
    }
    if (wood) gr.FillSolidRect(0,0,W,H,0x4d17100b);
}
function vinylWoodPlateCached() {
    if (vinylWood===undefined) vinylWood=vinylWoodPlate();
    return vinylWood;
}
function vinylWoodPlate() {
    if (FLOOR.key && FLOOR.key.endsWith("real-dark\\") && FLOOR.img) return FLOOR.img.plate;
    const path=THEME_ROOT+"assets\\render\\floor\\real-dark\\plate.jpg";
    return utils.IsFile(path) ? d2d.Image(path) : null;
}
function vinylScreenPaint(gr) {
    immersionCatalog();
    const m=vinylAssets(),g=vinylCamera(),r=IMMERSION;
    const deck=immersionDeckLayout(g);
    vinylTable(gr,deck.room);
    vinylWall(gr,deck.room);
    const source=immersionRacks(gr,deck.room);
    const {scene,hardware}=deck;
    const h=SPIN.cue ? SPIN.cue.handle : fb.GetNowPlaying(), c=h && cover(h,()=>window.Repaint());
    const album=immersionDeckAlbum(h);
    const art=SPIN.cue?.art || c && c.img || (album && thumbOf(album)?.img), loaded=!!SPIN.cue || fb.IsPlaying;
    const sleeve=scene.sleeve.map(p=>vinylPoint(p,deck,true));
    const identity=loaded && (album?.key || (h && albumKey(h)));
    if (r.playingSleeve && r.playingSleeve.key!==identity) r.playingSleeve=null;
    if (loaded && !r.record) {
        const inspection=r.playingSleeve;
        if (!inspection?.progress.x) {
            const edge=album && jacketPalettes.get(coverKey(album))?.palette.strip;
            gr.FillPolygon(0x52000000,0,quadPts(sleeve,3*deck.k,7*deck.k,1));
            gr.FillPolygon(edge ? mix(edge,0xff181615,.56) : 0xff24211f,0,quadPts(sleeve,0,1.4*deck.k,1));
            quadImage(gr,art || vinylImage(m.fallback),sleeve,0,0,1);
            if (VPLAYER.manual && !r.camera.to && identity)
                hits.polygon("imm-playing-jacket",sleeve,identity);
        }
    }
    if (hardware.floorShadow) vinylBlit(gr,hardware.floorShadow,deck.dx,deck.dy,deck.k);
    vinylDeck(gr,deck,art,loaded,spinArmPose());
    if (r.camera.to) hits.polygon("spinning-deck",deckBounds(deck));
    spinDraw(gr,deck,VPLAYER.manual && !r.camera.to && r.camera.x<.012);
    if (VPLAYER.manual) {
        immersionDrawInspection(gr,source);
        immersionDrawSleeve(gr,deck,sleeve);
        if (loaded && !r.record) immersionDrawPlayingSleeve(gr,sleeve,album,art,h);
        const panels=immersionPanelLayout();
        immersionControls(gr,panels.details);
        spinDrawBoard(gr,panels.queue);
    }
}
function immersionDeckAlbum(handle) {
    return SPIN.cue?.album || (handle && LIB.albumMap.get(albumKey(handle)));
}
