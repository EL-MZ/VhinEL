"use strict";

const STANDARD_FINISHES = [
    ["wood","Walnut"], ["chalk","White marble"], ["onyx","Black marble"],
    ["lagoon","Lagoon marble"], ["plain","Plain charcoal"]
];
const ROOM_FINISHES=[...STANDARD_FINISHES,["woodfloor012","Wood floor 012"],["woodfloor016","Wood floor 016"],
    ["woodfloor022","Wood floor 022"]];
if (!ROOM_FINISHES.some(([key])=>key===VPLAYER.surface)) {
    VPLAYER.surface="lagoon";
    setSetting("vinylScreenSurface",VPLAYER.surface);
}
const RACK_FINISHES=[...STANDARD_FINISHES.filter(([key])=>key!=="plain"),["natural-walnut","Natural walnut veneer"]];
const WALL_FINISHES=[["plaster","Original plaster"],["paintedplaster001","Painted plaster 001"],
    ["paintedplaster002","Painted plaster 002"],["paintedplaster004","Painted plaster 004"]];
const savedRackFinish=getSetting("vinylRackFinish","natural-walnut");
const IMMERSION = {
    camera:Spring(0,6.5,.0005), focus:Spring(0,7.5,.002), depth:Spring(0,10,.002),
    shelves:null, rows:new Map(), group:0, details:false, requested:"",
    inspect:null, record:null, playingSleeve:null, tracks:null, first:0, notice:"", noticeTimer:0,
    material:null, materialKey:"",
    wallFinish:getSetting("vinylWallFinish","paintedplaster002"),
    rackFinish:RACK_FINISHES.some(([key])=>key===savedRackFinish) ? savedRackFinish : "natural-walnut"
};
const ROOM_CRATE_SCALE=2, ROOM_CRATE_SPACING=1100, ROOM_CRATE_Y=455;
const ROOM_CRATE_CENTER_X=1870;
const immersionCrateX=gi=>ROOM_CRATE_CENTER_X-(gi-(SHELVES.length-1)/2)*ROOM_CRATE_SPACING;
const immersionRow=()=>IMMERSION.rows.get(IMMERSION.group);
const immersionSelected=()=>IMMERSION.shelves?.[IMMERSION.group]?.albums[immersionRow()?.sel];
// Bring long stacks forward as they are browsed, keeping the focused cover clear of the next crate.
const immersionRackScroll=(i,row)=>Math.max(shelfScroll(i,row),slotOf(row,i)-8);

function immersionRowState(gi,i=0) {
    const r=IMMERSION;
    if (!r.rows.has(gi)) {
        const row=r.shelves[gi], scroll=immersionRackScroll(i,row);
        r.rows.set(gi,{sel:i,flip:Spring(i,14,.002),scroll:Spring(scroll,9,.002)});
    }
    return r.rows.get(gi);
}
function immersionResetRack(gi) {
    const r=IMMERSION, state=r.rows.get(gi);
    if (!state) return;
    state.sel=state.flip.to=0;
    state.scroll.to=immersionRackScroll(0,r.shelves[gi]);
}
function immersionFollowDepth(reset) {
    const r=IMMERSION, row=immersionRow(), shelf=r.shelves?.[r.group];
    if (!row || !shelf?.albums.length) return;
    const i=clamp(row.flip.x,0,shelf.albums.length-1), first=Math.floor(i);
    const next=Math.min(first+1,shelf.albums.length-1);
    r.depth.to=crateDepth(lerp(slotOf(shelf,first),slotOf(shelf,next),i-first)-row.scroll.x,shelf.albums.length);
    if (reset) { r.depth.x=r.depth.to; r.depth.v=0; }
}
function immersionCatalog(wanted) {
    const r=IMMERSION;
    if (r.shelves===SHELVES) return;
    const previous=immersionSelected()?.key || wanted?.key;
    r.shelves=SHELVES; r.requested=""; r.tracks=null; r.rows.clear(); r.inspect=null;
    r.group=clamp(r.group,0,Math.max(0,SHELVES.length-1));
    if (previous) {
        const group=SHELVES.findIndex(shelf=>shelf.albums.some(a=>a.key===previous));
        if (group>=0) {
            r.group=group;
            if (r.camera.to) immersionRowState(group,SHELVES[group].albums.findIndex(a=>a.key===previous));
        }
    }
    r.focus.x=r.focus.to=r.group;
    r.focus.v=0;
    immersionFollowDepth(true);
}
function immersionEnter() {
    const r=IMMERSION, h=fb.GetNowPlaying();
    immersionCatalog(SPIN.cue?.album || (h && LIB.albumMap.get(albumKey(h))) || curAlbum());
    Object.assign(r.camera,{x:0,to:0,v:0});
    r.focus.x=r.focus.to=r.group;
    r.focus.v=0;
    r.rows.clear();
    r.details=false; r.first=0; r.notice=""; r.inspect=null; r.record=null; r.playingSleeve=null;
}
function immersionBrowse(on,gi=IMMERSION.group) {
    const r=IMMERSION;
    if (on && SHELVES.length) {
        if (r.group!==gi || !r.camera.to && r.inspect?.closing) {
            r.inspect=null;
            immersionResetRack(r.group);
        }
        const fromDeck=!r.camera.to && r.camera.x===0;
        if (fromDeck) { r.focus.x=gi; r.focus.v=0; }
        r.group=gi; r.focus.to=gi;
        immersionRowState(gi);
        if (fromDeck) immersionFollowDepth(true);
        r.record=null;
        r.playingSleeve=null;
    } else if (!on) {
        if (r.inspect && !r.record) {
            r.inspect.closing=true;
            immersionFaceFront(r.inspect);
        }
        else {
            r.inspect=null;
            immersionResetRack(r.group);
        }
    }
    r.camera.to=on ? 1 : 0; r.first=0; r.notice="";
    SPIN.press=null;
    clock.wake(); window.Repaint();
}
function immersionSelect(step) {
    const r=IMMERSION, row=immersionRow();
    if (!row || r.inspect) return;
    const shelf=r.shelves[r.group], i=clamp(row.sel+step,0,shelf.albums.length-1);
    row.sel=row.flip.to=i; row.scroll.to=immersionRackScroll(i,shelf);
    r.first=0; r.notice="";
    clock.wake(); window.Repaint();
}
function immersionShelf(step) {
    if (SHELVES.length) immersionBrowse(true,clamp(IMMERSION.group+step,0,SHELVES.length-1));
}
function immersionInspect(i) {
    const r=IMMERSION, row=immersionRow();
    if (!row) return;
    if (r.inspect?.i===i && r.inspect.progress>=2 && !r.inspect.closing) {
        r.inspect.taking=true;
        immersionFaceFront(r.inspect);
        clock.wake();
        return;
    }
    if (r.inspect) return;
    immersionSelect(i-row.sel);
    const album=immersionSelected();
    if (!album) return;
    r.inspect={i,album,progress:0,yaw:0,turnTarget:0,closing:false,art:thumbOf(album)?.img || vinylImage(vinylAssets().fallback),
        cover:cover(albumFirst(albumOf(album) || album),()=>window.Repaint())};
    r.first=0; clock.wake(); window.Repaint();
}
function immersionTakeSleeve() {
    const r=IMMERSION, inspect=r.inspect;
    if (!inspect?.face) return;
    r.record={album:inspect.album,art:inspect.art,from:inspect.face,origin:{gi:r.group,i:inspect.i},
        yaw:0,turnTarget:0,pull:0,center:null,grip:null,turn:null};
    vinylPhase("travel",r.record);
    immersionBrowse(false);
}
// Integrate the camera springs over the whole frame so a slow paint doesn't change the easing.
function immersionCameraStep(s,dt) {
    if (REDUCE_MOTION) {
        s.x=s.to; s.v=0;
        return false;
    }
    const offset=s.x-s.to, rate=s.v+s.w*offset, decay=Math.exp(-s.w*dt);
    s.x=s.to+(offset+rate*dt)*decay;
    s.v=(s.v-s.w*rate*dt)*decay;
    if (Math.abs(s.x-s.to)>=s.eps || Math.abs(s.v)>=s.eps*5) return true;
    s.x=s.to; s.v=0;
    return false;
}
const immersionCameraMoving=()=>IMMERSION.camera.x!==IMMERSION.camera.to || IMMERSION.focus.x!==IMMERSION.focus.to ||
    !!IMMERSION.camera.to && IMMERSION.depth.x!==IMMERSION.depth.to;
function immersionUpdate(dt) {
    const r=IMMERSION;
    let moving=immersionCameraStep(r.camera,dt);
    moving=immersionCameraStep(r.focus,dt) || moving;
    const playing=r.playingSleeve;
    if (playing) {
        moving=vinylTurnUpdate(playing,dt) || moving;
        if (playing.closing && playing.yaw===playing.turnTarget) playing.progress.to=0;
        moving=stepSpring(playing.progress,dt) || moving;
        if (!playing.progress.x && !playing.progress.to) r.playingSleeve=null;
    }
    const row=immersionRow(), inspect=r.inspect, record=r.record;
    let selecting=false;
    if (row) {
        selecting=stepSpring(row.flip,dt);
        selecting=stepSpring(row.scroll,dt) || selecting;
    }
    for (const [gi,state] of r.rows) {
        if (gi===r.group) continue;
        moving=stepSpring(state.flip,dt) || moving;
        moving=stepSpring(state.scroll,dt) || moving;
    }
    if (r.camera.to) {
        immersionFollowDepth(false);
        moving=immersionCameraStep(r.depth,dt) || moving;
    }
    if (inspect) moving=vinylTurnUpdate(inspect,dt) || moving;
    if (inspect?.taking && !inspect.closing && inspect.yaw===inspect.turnTarget) {
        immersionTakeSleeve();
        moving=true;
    } else if (inspect && (!selecting || inspect.closing)) {
        const t=inspect.progress, target=inspect.closing ? 0 : 2;
        const direction=Math.sign(target-t);
        if (direction && (!inspect.closing || inspect.yaw===inspect.turnTarget)) {
            const lifting=direction>0 ? t<1 : t<=1;
            const next=t+direction*dt/(lifting ? INSP_LIFT : INSP_TURN);
            inspect.progress=REDUCE_MOTION ? target : direction>0 ? Math.min(next,target) : Math.max(next,target);
            moving=true;
        }
        if (inspect.closing && inspect.progress===0) {
            r.inspect=null;
            if (!r.camera.to) {
                immersionResetRack(r.group);
                moving=true;
            }
        }
    }
    if (record?.phase==="travel") {
        if (vinylProgress(720,record)>=1 && r.camera.x<.012) vinylPhase("sleeve",record);
        else moving=true;
    } else if (record) {
        const animating=vinylUpdateSleeve(record,dt,()=>{
            const shelf=r.shelves?.[record.origin.gi];
            const album=shelf?.albums.find(a=>a.key===record.album.key) || LIB.albumMap.get(record.album.key);
            if (!album || !spinCueAlbum(album)) return false;
            SPIN.cue.art=record.art;
            r.record=null;
            return true;
        });
        moving=moving || animating;
    }
    return moving || selecting;
}
function immersionAlbum() {
    if (IMMERSION.camera.to) return immersionSelected();
    if (IMMERSION.record) return IMMERSION.record.album;
    const h=SPIN.cue?.handle || fb.GetNowPlaying();
    return SPIN.cue?.album || (h && LIB.albumMap.get(albumKey(h)));
}
function immersionTracks(album) {
    if (!album) return null;
    const r=IMMERSION;
    if (r.tracks?.album===album && r.tracks.version===LIB.groupsVer) return r.tracks;
    const list=albumHandles(album);
    if (!list) return null;
    return r.tracks={album,list,version:LIB.groupsVer,titles:new Map()};
}
function immersionButton(gr,id,label,x,y,w,h,primary=false,data) {
    const bg=primary ? 0xffd5af80 : 0xf0242b29, ink=primary ? 0xff211e19 : 0xfff1ede2;
    gr.FillSolidRect(x,y,w,h,bg);
    box(gr,x,y,w,h,primary ? 0xffeed1ab : 0xff64706b);
    gr.DrawText(label,fontFor(label,11,600),ink,x+dp(3),y,w-dp(6),h,DT_CENTER_SINGLE|DT_ELLIPSIS);
    hits.add(id,x,y,w,h,data);
}
function immersionChangeFinish(x,y) {
    const menu=window.CreatePopupMenu(), choices=[null];
    for (const [label,options,current] of [["Floor",ROOM_FINISHES,VPLAYER.surface],
        ["Rack",RACK_FINISHES,IMMERSION.rackFinish],["Wall",WALL_FINISHES,IMMERSION.wallFinish]]) {
        const sub=window.CreatePopupMenu();
        for (const [key,name] of options)
            sub.AppendMenuItem(current===key ? 8 : 0,choices.push([label,key])-1,name);
        sub.AppendTo(menu,0,label);
    }
    const choice=choices[menu.TrackPopupMenu(x,y)];
    if (!choice) return;
    const [surface,key]=choice;
    if (surface==="Floor") return vinylSurface(key);
    if (surface==="Rack") { IMMERSION.rackFinish=key; setSetting("vinylRackFinish",key); }
    else { IMMERSION.wallFinish=key; setSetting("vinylWallFinish",key); }
    window.Repaint();
}
function immersionSectionMenu(hit) {
    const r=IMMERSION, menu=window.CreatePopupMenu();
    SHELVES.forEach((s,i)=>menu.AppendMenuItem(i===r.group ? 8 : 0,i+1,
        (i+1)+"  "+rowName(s,true).replace(/&/g,"&&")));
    const id=menu.TrackPopupMenu(hit.x,hit.y+hit.h);
    if (id) immersionBrowse(true,id-1);
}
function immersionNotice(message) {
    const r=IMMERSION;
    r.notice=message;
    if (r.noticeTimer) window.ClearTimeout(r.noticeTimer);
    r.noticeTimer=window.SetTimeout(()=>{r.notice=""; r.noticeTimer=0; window.Repaint();},1700);
    window.Repaint();
}

function immersionRacks(gr,g) {
    const r=IMMERSION, k=g.k*ROOM_CRATE_SCALE, array=g.array || vinylArray();
    if (!SHELVES.length) return;
    const visible=[], inspect=r.inspect;
    let source, selectedPlate, hoverPlate;
    THUMB_KEEP.clear();
    const centerIndex=(SHELVES.length-1)/2+(ROOM_CRATE_CENTER_X-(W/2-g.dx)/g.k)/ROOM_CRATE_SPACING;
    const radius=Math.ceil((W/2+900*k)/(ROOM_CRATE_SPACING*g.k))+1;
    for (let gi=Math.min(SHELVES.length-1,Math.ceil(centerIndex)+radius);gi>=Math.max(0,Math.floor(centerIndex)-radius);gi--) {
        const row=SHELVES[gi], center=immersionCrateX(gi);
        const origin=vinylPoint([center,ROOM_CRATE_Y*g.depthScale],g,true);
        const state=immersionRowState(gi), active=gi===r.group;
        const ax=array.axes.y;
        const railOrigin=origin[0]-state.scroll.x*CRATE_PITCH*ax[0]*k;
        const front=railOrigin+CRATE_LIP*ax[0]*k;
        const back=railOrigin+crateRearDepth(row.albums.length)*ax[0]*k;
        if (back+260*k<0 || front-260*k>W) continue;
        const removedIndex=r.record?.origin.gi===gi ? r.record.origin.i : -1;
        const albumRemoved=removedIndex>=0 && row.albums[removedIndex]?.key===r.record.album.key;
        const lift=active && inspect ? easeInOut(clamp(inspect.progress,0,1)) : 0;
        const turn=active && inspect ? easeInOut(clamp(inspect.progress-1,0,1)) : 0;
        const tint=clamp(Math.abs(gi-r.focus.x)*.13*g.travel,0,.48);
        let first=-1,last=-1;
        for (let i=0;i<row.albums.length;i++) {
            const d=crateDepth(slotOf(row,i)-state.scroll.x,row.albums.length);
            const x=origin[0]+d*ax[0]*k, y=origin[1]+d*ax[1]*k;
            if (x-240*k>W || x+290*k<0 || y-590*k>H || y+150*k<0) continue;
            if (first<0) first=i;
            last=i;
        }
        if (first>=0) visible.push({row,state,active,first,last});
        drawVinylCrate(gr,gi,row,state,origin,k,first<0 ? 0 : first,last,{
            array, alpha:255, tint, selected:albumRemoved ? removedIndex : active ? state.sel : -1,
            lift, extracted:turn>0 || albumRemoved, art:active && inspect ? inspect.art : null,
            hit:hit=>{
                const id=r.camera.to && active && !hit.board ? "imm-sleeve" : "imm-crate";
                const data=id==="imm-sleeve" ? hit.i : gi;
                for (const q of hit.panels || [hit.quad]) hits.polygon(id,q,data);
            },
            jacket:(it,face,plate,center)=>{
                if (it.isSel && active && inspect) source={face,center};
                if (it.isSel && active && r.camera.to && !inspect) {
                    selectedPlate=plate;
                    for (const [x,y] of face) gr.FillSolidRect(Math.round(x-dp(2)),Math.round(y-dp(2)),dp(4),dp(4),C.accent);
                } else if (active && !inspect && AR.hoverMode==="label" && SPIN.hover?.id==="imm-sleeve" && SPIN.hover.data===it.i) {
                    hoverPlate=plate;
                }
            },
            outline:i=>active && r.camera.to && !inspect && i!==state.sel && AR.hoverMode==="outline" &&
                SPIN.hover?.id==="imm-sleeve" && SPIN.hover.data===i
        });
    }
    for (const p of [selectedPlate,hoverPlate]) if (p) drawCasePlate(gr,p.a,p.ox,p.oy,p.k,p.alpha,casePlateTitle(p.a),p.top);
    visible.sort((a,b)=>Number(b.active)-Number(a.active));
    const wanted=[], nearby=[];
    for (const {row,first,last,state} of visible) {
        const selected=clamp(state.sel,first,last);
        for (let d=0;d<=Math.max(last-selected,selected-first);d++) {
            if (selected+d<=last) wanted.push(row.albums[selected+d]);
            if (d && selected-d>=first) wanted.push(row.albums[selected-d]);
        }
        const flip=Math.floor(state.flip.x);
        const from=Math.max(first,Math.min(flip,state.sel)-2), to=Math.min(last,Math.max(flip,state.sel)+1);
        nearby.push(...row.albums.slice(from,Math.max(from,to+1)));
    }
    const signature=wanted.map(a=>a.key).join("\u0001")+"|"+nearby.map(a=>a.key).join("\u0001");
    if (r.requested!==signature) {
        r.requested=signature;
        requestThumbs(wanted);
        scheduleCrateJackets(wanted,nearby);
    }
    return source;
}

const screenJacketFace=(pose,g)=>pose.face.map(p=>vinylPoint(p,g));
// Both quads are affine projections of the same sleeve plane.
function fitInspectionPose(pose,g,face,from=screenJacketFace(pose,g)) {
    const u=crateDelta(from[1],from[0]), v=crateDelta(from[3],from[0]), area=crateCross(u,v);
    if (Math.abs(area)<.001) return pose;
    const U=crateDelta(face[1],face[0]), V=crateDelta(face[3],face[0]);
    const fit=p=>{
        const d=crateDelta(vinylPoint(p,g),from[0]);
        const a=crateCross(d,v)/area,b=crateCross(u,d)/area;
        return face[0].map((o,i)=>o+a*U[i]+b*V[i]);
    };
    const projected=pose.face.map(fit);
    return {...pose,face:projected,edge:pose.edge.map(fit),fold:pose.fold.map(fit),
        faceWidth:Math.hypot(...crateDelta(projected[1],projected[0])),
        edgeWidth:pose.edgeWidth*g.k,point:(u,v)=>fit(pose.point(u,v))};
}
function immersionInspectionHit(id,inspect,display,front) {
    inspect.span=Math.hypot(...crateDelta(front[1],front[0]));
    const value=inspect.key ?? inspect.i;
    for (const panel of [display.face,display.edge,display.fold]) hits.polygon(id,panel,value);
    if (display.faceWidth<dp(6)) {
        const [x,y]=vinylMix(display.face[0],display.face[1],.5);
        const bottom=vinylMix(display.face[3],display.face[2],.5);
        hits.segment(id,[x,y],bottom,dp(5));
    }
}
function immersionDrawInspection(gr,source) {
    const inspect=IMMERSION.inspect;
    if (!inspect || !source) return;
    const t=easeInOut(clamp(inspect.progress-1,0,1));
    if (!t) return;
    const j=vinylAssets().jacket, k=Math.min(W*(spinCompact() ? .64 : .33)/856,H*.48/742);
    const g={x:W*(spinCompact() ? .50 : .43)-j.center[0]*k,y:H*.42-j.center[1]*k,k};
    const from=source.face, startWidth=from[1][0]-from[0][0];
    const frame=vinylInspectionFrame(t,0,startWidth,source.center,g);
    const first=vinylInspectionFrame(0,0,startWidth,source.center,g);
    const start=screenJacketFace(first.jacket,first.layout), path=screenJacketFace(frame.jacket,frame.layout);
    const end=screenJacketFace(inspectionPose(j,0),g);
    const last=vinylInspectionFrame(1,0,startWidth,source.center,g);
    const stop=screenJacketFace(last.jacket,last.layout);
    const face=path.map((p,i)=>p.map((v,d)=>v+lerp(from[i][d]-start[i][d],end[i][d]-stop[i][d],t)));
    inspect.face=face;
    if (t===1 && inspect.cover?.img) inspect.art=inspect.cover.img;
    const turned=t===1 ? vinylInspectionFrame(t,inspect.yaw,startWidth,source.center,g) : frame;
    const display=fitInspectionPose(turned.jacket,frame.layout,face,path);
    paintInspectionJacket(gr,inspect.album,inspect.art,display,{x:0,y:0,k:1},255,0);
    if (!inspect.closing && !inspect.taking && t===1) immersionInspectionHit("imm-inspected",inspect,display,face);
}
function immersionDrawPlayingSleeve(gr,rest,album,art,handle) {
    const inspect=IMMERSION.playingSleeve;
    if (!inspect?.progress.x || inspect.key!==(album?.key || (handle && albumKey(handle)))) return;
    const j=vinylAssets().jacket, t=clamp(inspect.progress.x,0,1);
    const k=Math.min(W*.34/856,H*.57/742);
    const layout={x:W*.32-j.center[0]*k,y:H*.48-j.center[1]*k,k};
    const front=inspectionPose(j,0), upright=screenJacketFace(front,layout);
    const face=rest.map((p,i)=>vinylMix(p,upright[i],t));
    const pose=inspectionPose(j,inspect.yaw);
    const display=fitInspectionPose(pose,layout,face,upright);
    paintInspectionJacket(gr,album || {key:inspect.key},art,display,{x:0,y:0,k:1},255,0);
    if (!inspect.closing) immersionInspectionHit("imm-playing-inspected",inspect,display,face);
}
function immersionFaceFront(inspect) {
    inspect.turn=null;
    const circle=2*Math.PI;
    inspect.turnTarget=Math.round(inspect.yaw/circle)*circle;
}
function immersionClosePlayingSleeve() {
    const inspect=IMMERSION.playingSleeve;
    if (!inspect) return false;
    immersionFaceFront(inspect);
    clock.wake();
    // Turn the front outward before lowering to the tabletop.
    inspect.closing=true;
    return true;
}
function immersionSleeveLayout(g) {
    const m=vinylAssets(), j=m.jacket, {scene,hardware}=g;
    const held=m.transfer[0], sourceRadius=held.discAxes.x[0]-held.center[0];
    const radius=Math.hypot(hardware.rimAxes.X[0]-hardware.seat[0],hardware.rimAxes.Y[0]-hardware.seat[0]);
    const k=g.k*radius/sourceRadius;
    const [cx,cy]=vinylPoint(scene.center,g,true);
    const y=cy-hardware.base.crop[3]*.18*g.k;
    return {x:cx-j.center[0]*k,y:y-j.center[1]*k,k,deckK:g.k,dx:g.dx,dy:g.dy,hardware};
}
function immersionDrawSleeve(gr,deck,tableFace) {
    const s=IMMERSION.record;
    if (!s) return;
    const m=vinylAssets(), g=immersionSleeveLayout(deck), pose=inspectionPose(m.jacket,s.yaw);
    if (s.phase==="travel") {
        const t=easeInOut(vinylProgress(720,s));
        const face=screenJacketFace(pose,g).map((p,i)=>vinylMix(s.from[i],p,t));
        paintInspectionJacket(gr,s.album,s.art,fitInspectionPose(pose,g,face),{x:0,y:0,k:1},255,t);
        return;
    }
    const layingDown=s.phase==="settle";
    drawVinylSleeve(gr,s.album,s.art,g,s,255,false,!layingDown);
    if (layingDown) {
        const t=easeInOut(vinylProgress(m.animation.transferDurationMs,s));
        const face=screenJacketFace(pose,g).map((p,i)=>vinylMix(p,tableFace[i],t));
        paintInspectionJacket(gr,s.album,s.art,fitInspectionPose(pose,g,face),{x:0,y:0,k:1},255,0);
    }
    const message=s.phase==="carry" ? "DROP ON THE PLATTER" : s.phase==="sleeve" && !pose.back ? "PULL RECORD BY THE RIM" : "";
    if (message) {
        const [x,y]=vinylPoint(m.jacket.opening[1],g);
        const w=dp(192), h=dp(24), left=Math.max(dp(12),x-w), top=Math.min(H-h-dp(8),y+dp(10));
        gr.FillSolidRect(left,top,w,h,0xe9202726);
        spinText(gr,message,left,top,w,h,dp(11),0xffefe4cf,600,DT_CENTER_SINGLE);
    }
    if (s.phase!=="sleeve") return;
    const screen=q=>q.map(p=>vinylPoint(p,g));
    if (!pose.back && s.yaw===s.turnTarget)
        hits.polygon("imm-rim",screen(m.pull.rimHit));
    hits.polygon("imm-jacket",screen(pose.face));
}
function immersionGesture(x,y,hit) {
    const r=IMMERSION;
    const inspect=hit?.id==="imm-inspected" ? r.inspect : hit?.id==="imm-playing-inspected" ? r.playingSleeve : null;
    if (inspect) {
        vinylTurnStart(inspect,x,inspect.span);
        return true;
    }
    const s=IMMERSION.record, target=hit?.id==="imm-rim" ? "rim" : hit?.id==="imm-jacket" ? "jacket" : "";
    return !!target && s && vinylDown(x,y,s,immersionSleeveLayout(immersionDeckLayout(vinylCamera())),target);
}
function immersionDrag(x,y,release,cancel=false) {
    const r=IMMERSION, inspect=r.inspect?.turn ? r.inspect : r.playingSleeve;
    if (inspect?.turn) {
        if (!cancel) vinylTurnMove(inspect,x);
        if (release) {
            const turn=inspect.turn, hit=cancel ? null : hits.at(x,y);
            inspect.turn=null;
            if (!turn.moved && hit?.id===(inspect===r.inspect ? "imm-inspected" : "imm-playing-inspected"))
                immersionAction(hit);
            else inspect.turnTarget=cancel ? turn.original : Math.round(inspect.yaw/Math.PI)*Math.PI;
            clock.wake();
        }
        return true;
    }
    const s=r.record;
    if (!s || !(s.turn || s.grip)) return false;
    const g=immersionSleeveLayout(immersionDeckLayout(vinylCamera()));
    if (!cancel) vinylMove(x,y,s,g);
    if (release) vinylRelease(cancel,s,g);
    return true;
}
function immersionEscape() {
    const r=IMMERSION;
    if (immersionDrag(0,0,true,true)) return true;
    if (immersionClosePlayingSleeve()) return true;
    if (r.inspect) { r.inspect.closing=true; immersionFaceFront(r.inspect); clock.wake(); return true; }
    if (r.camera.to) { immersionBrowse(false); return true; }
    if (r.record) { r.record=null; window.Repaint(); return true; }
    if (r.details) { r.details=false; window.Repaint(); return true; }
    return false;
}
function immersionPanelLayout() {
    const {details}=IMMERSION, edge=dp(10), gap=dp(12);
    const y=dp(57), count=SPIN.entries.length;
    const open=SPIN.drawer.to || SPIN.drawer.x>.01;
    const available=Math.max(0,H-y-edge);
    const short=available<dp(395);
    const queue={edge,line:dp(short ? 25 : 37),header:dp(short ? 31 : 45),pad:dp(short ? 8 : 13)};
    const detail={y,row:dp(short ? 22 : 30),base:dp(98)};
    const queueMin=queue.header+queue.line+queue.pad;
    const detailMin=detail.base+detail.row;
    const reserve=details ? (open ? Math.min(available*.55,
        Math.max(detailMin,available-gap-queueMin-queue.line*Math.min(4,Math.max(0,count-1)))) : available-dp(44)-gap) : 0;
    detail.lines=clamp(Math.floor((reserve-detail.base)/detail.row),1,8);
    detail.maxHeight=detail.base+detail.lines*detail.row;
    queue.minY=details ? y+detail.maxHeight+gap : y;
    return {details:detail,queue};
}
function immersionFile(gr,layout) {
    const r=IMMERSION, rack=!!r.camera.to, compact=spinCompact();
    const a=immersionAlbum(), tracks=immersionTracks(a), n=tracks?.list.Count || 0;
    const pad=dp(14), edge=dp(12), {y,row,lines,base}=layout;
    const w=compact ? Math.min(W-2*edge,dp(440)) : Math.min(dp(390),W*.37);
    const h=n ? base+Math.min(n,lines)*row : dp(65)+row;
    const x=W-w-edge;
    gr.FillSolidRect(x+dp(3),y+dp(5),w,h,0x44000000);
    gr.FillSolidRect(x,y,w,h,0xff252c29); box(gr,x,y,w,h,0xff737771);
    hits.add("imm-file",x,y,w,h);
    const label=a?.title || (rack ? (LIB.live ? "No records in library" : "Loading records\u2026") : (fb.IsPlaying && T.info?.album) || "No record on the platter");
    spinText(gr,label,x+pad,y+dp(9),w-2*pad,dp(27),dp(19),0xfff0e9dc,600);
    spinText(gr,[a?.artist || (!rack && fb.IsPlaying && T.info?.artist),a?.year].filter(Boolean).join("  /  "),x+pad,y+dp(38),w-2*pad,dp(21),dp(12),0xffc2c8bb);
    const top=y+dp(65);
    if (!n) {
        spinText(gr,rack && !a && LIB.live ? "Add music to your foobar2000 library." : "No library tracks available",x+pad,top,w-2*pad,row,dp(12),0xffbdc5b9);
        return;
    }
    r.first=clamp(r.first,0,Math.max(0,n-lines));
    const shown=Math.min(n,lines);
    for (let j=0;j<shown;j++) {
        const i=r.first+j, yy=top+j*row, plus=dp(36);
        if (!tracks.titles.has(i)) tracks.titles.set(i,TF_TITLE.EvalWithMetadb(tracks.list[i]));
        gr.FillSolidRect(x+pad,yy,w-2*pad,1,0xff46504a);
        spinText(gr,String(i+1).padStart(2,"0"),x+pad,yy,dp(28),row,dp(10),0xff9fa99e);
        spinText(gr,tracks.titles.get(i),x+pad+dp(28),yy,w-2*pad-plus-dp(30),row,dp(13),0xfff0e9dc);
        immersionButton(gr,"imm-enqueue","+",x+w-pad-plus,yy+dp(2),plus,row-dp(4),false,tracks.list[i]);
    }
    const foot=top+shown*row+dp(3), count=(r.first+1)+"\u2013"+(r.first+shown)+" / "+n;
    spinText(gr,r.notice || count+"     +  Add to queue",x+pad,foot,w-2*pad-dp(76),dp(25),dp(11),0xffbdcfba);
    if (r.first>0) immersionButton(gr,"imm-up","\u2191",x+w-pad-dp(68),foot,dp(31),dp(24),false,-lines);
    if (r.first+shown<n) immersionButton(gr,"imm-down","\u2193",x+w-pad-dp(31),foot,dp(31),dp(24),false,lines);
}
function immersionControls(gr,detailLayout) {
    const r=IMMERSION, gap=dp(6), edge=dp(12), bh=dp(30), rack=!!r.camera.to;
    const small=W<dp(755), showCam=!rack && !!spinningPresets()?.inclined && !r.record;
    const widths=(small ? [60,86,61,45,52] : [154,116,158,152,156]).map(dp);
    if (!showCam) widths[4]=0;
    const fit=clamp((W-2*edge-(showCam ? 4 : 3)*gap)/widths.reduce((a,b)=>a+b),0,1);
    const [browse,finish,details,full,cam]=widths.map(w=>Math.max(1,Math.floor(w*fit)));
    immersionButton(gr,"imm-browse",rack ? (small ? "DECK" : "TURNTABLE") : (small ? "RACKS" : "RECORD RACKS"),edge,edge,browse,bh);
    immersionButton(gr,"imm-finish","FINISHES",edge+browse+gap,edge,finish,bh);
    const px=W-edge-full;
    immersionButton(gr,"imm-details",small ? "DETAILS" : r.details ? "HIDE DETAILS" : "ALBUM DETAILS",px-gap-details,edge,details,bh);
    immersionButton(gr,"spinning-fullscreen",small ? (VPLAYER.fullscreen ? "EXIT" : "FULL") : (VPLAYER.fullscreen ? "EXIT FULLSCREEN" : "FULLSCREEN"),px,edge,full,bh);
    const sectionX=edge+browse+finish+2*gap;
    if (showCam) {
        const label=SPIN_CAMERAS.find(([key])=>key===SPIN.camera)?.[1] || "Inclined";
        immersionButton(gr,"spin-camera",small ? "CAM" : "CAM "+label.toUpperCase(),sectionX,edge,cam,bh,false,label);
    }
    if (rack && SHELVES.length>1 && sectionX+dp(145)<px-details-2*gap) {
        immersionButton(gr,"imm-section","SHELF "+(r.group+1)+" / "+SHELVES.length,sectionX,edge,dp(145),bh);
    }
    if (r.details) immersionFile(gr,detailLayout);
}
function immersionAction(hit) {
    const r=IMMERSION;
    switch (hit.id) {
    case "imm-playing-jacket":
        r.playingSleeve={key:hit.data, progress:Spring(0,14,.002), yaw:0,turnTarget:0,closing:false};
        r.playingSleeve.progress.to=1; clock.wake(); break;
    case "imm-playing-inspected": immersionClosePlayingSleeve(); break;
    case "imm-crate": immersionBrowse(true,hit.data); break;
    case "imm-sleeve": case "imm-inspected": immersionInspect(hit.data); break;
    case "spinning-deck": if (r.camera.to) immersionBrowse(false); break;
    case "imm-browse": immersionBrowse(!r.camera.to); break;
    case "spin-camera": spinCycleCamera(); break;
    case "imm-finish": immersionChangeFinish(hit.x,hit.y+hit.h); break;
    case "imm-section": immersionSectionMenu(hit); break;
    case "imm-details": r.details=!r.details; r.first=0; break;
    case "imm-up": case "imm-down": r.first+=hit.data; break;
    case "imm-enqueue": {
        const list=fb.CreateHandleList(); list.Add(hit.data);
        if (enqueueTracks(list)) immersionNotice("Added to queue");
        break;
    }
    }
}
function immersionWheel(step) {
    const r=IMMERSION, p=SPIN.pointer, hit=p && hits.at(p.x,p.y);
    if (r.record && (r.record.phase!=="sleeve" || r.record.turn)) return true;
    if (r.details && ["imm-file","imm-enqueue","imm-up","imm-down"].includes(hit?.id)) {
        r.first-=step; window.Repaint(); return true;
    }
    if (!r.camera.to) return false;
    immersionSelect(-step); return true;
}
