"use strict";

// A cue is a silent selection. Only stylus contact commits it to foobar2000.
const SPIN = { cue:null, lowerTimer:0, lowerAt:0, arm:null, press:null, pointer:null,
    camera:"front", drawer:Spring(0,11,.001), first:0, selected:-1, entries:[], titles:new Map(), board:null, fader:null };
const SPIN_CAMERAS=[["inclined","Inclined"],["front","Front"]];
let spinningViews, legacySpinning;
function spinningPresets() {
    if (spinningViews!==undefined) return spinningViews;
    spinningViews=null;
    try {
        const path=VINYL_DIR+"room-deck\\geometry.json";
        if (utils.IsFile(path)) {
            const views=JSON.parse(utils.ReadTextFile(path,65001));
            spinningViews=Object.fromEntries(Object.entries(views).filter(([,view])=>
                [view.base,view.floorShadow,view.record?.surface,view.spindle,view.shadow,view.knob,
                    ...view.arm.map(pose=>pose.sprite)].every(sprite=>sprite &&
                        utils.IsFile(VINYL_DIR+sprite.png.replace(/\//g,"\\")))));
        }
    } catch (e) { console.log("VHINEL deck presets: "+e); }
    return spinningViews;
}
function spinningHardware() {
    const views=spinningPresets();
    return views?.[SPIN.camera] || views?.inclined || (legacySpinning ||= {
        ...vinylAssets().deck,
        ...JSON.parse(utils.ReadTextFile(VINYL_DIR+"stage\\geometry.json",65001)),
    });
}
function spinCycleCamera() {
    if (IMMERSION.camera.to || IMMERSION.record) return;
    const views=spinningPresets();
    if (!views?.inclined) return;
    const available=SPIN_CAMERAS.filter(([key])=>views[key]);
    const next=(available.findIndex(([key])=>key===SPIN.camera)+1)%available.length;
    const [key]=available[next];
    const view=views[key];
    // Fill the bitmap cache before the active geometry and hit targets switch.
    for (const sprite of [view.base,view.floorShadow,view.record.surface,view.spindle,view.shadow,view.knob,
        ...view.arm.map(pose=>pose.sprite)]) vinylImage(sprite);
    spinCancelPress();
    SPIN.camera=key;
}
function deckBounds(g) {
    const [x,y,w,h]=g.hardware.base.crop;
    return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>vinylPoint(p,g,true));
}
function spinCompact() { return W/H<1.32 || W<dp(760); }
function spinCancelLower() {
    if (SPIN.lowerTimer) window.ClearTimeout(SPIN.lowerTimer);
    SPIN.lowerTimer=0;
}
function spinLeave() {
    spinCancelLower();
    IMMERSION.inspect=null; IMMERSION.record=null;
    SPIN.press=null; SPIN.pointer=null; SPIN.hover=null; SPIN.board=null;
    Object.assign(SPIN.drawer,{x:0,to:0,v:0});
}
function spinTrackChanged() {
    spinCancelLower();
    if (SPIN.press?.id==="spin-seek") spinCancelPress();
    SPIN.cue=null;
    if (VPLAYER.phase==="ready") vinylPhase("playing");
}
function spinSetCue(cue,i) {
    if (SPIN.press?.id==="spin-seek") spinCancelPress();
    cue.index=i;
    cue.handle=cue.online ? null : cue.list[i];
    if (cue.handle) {
        const v=TF_INFO.EvalWithMetadb(cue.handle).split("\u0001");
        cue.info={title:v[0],artist:v[1],album:v[2],codec:v[4],bitrate:v[5],rate:+v[6],bits:+v[7],lossless:v[14]==="1"};
    } else {
        const song=cue.list[i];
        cue.info={title:song.title,artist:song.artists.join(" / "),album:song.album || cue.album.title};
    }
    cue.timing=cue.starts ? {before:cue.starts[i],total:cue.total} : vinylTimingFor(cue.handle);
    SPIN.cue=cue; VPLAYER.trackAt=performance.now();
    window.Repaint();
}
function spinCueAlbum(album, trackIndex) {
    const full=albumOf(album) || album, online=isOnline(album);
    const list=online ? full.online.songs : albumHandles(album);
    const count=list && (online ? list.length : list.Count);
    if (!count) return false;
    const want=online ? album.song : itemTrack(album);
    let index=0,total=0;
    const starts=[];
    for (let i=0;i<count;i++) {
        starts.push(total);
        total+=online ? (list[i].ms || 0)/1000 : Math.max(0,list[i].Length || 0);
        if (want && (online ? list[i]===want : sameQueuedTrack(list[i],want))) index=i;
    }
    if (fb.IsPlaying && !fb.IsPaused) fb.PlayOrPause();
    spinSetCue({album,online,list,count,starts,total},trackIndex === undefined ? index : clamp(trackIndex,0,count-1));
    return true;
}
function spinLower(action) {
    spinCancelLower();
    SPIN.lowerAt=performance.now();
    SPIN.lowerTimer=window.SetTimeout(()=>{
        SPIN.lowerTimer=0;
        if (VPLAYER.screen) action();
        window.Repaint();
    },REDUCE_MOTION ? 1 : 320);
    clock.wake(); window.Repaint();
}
function spinToggle() {
    if (!SPIN.cue && !fb.IsPlaying) { immersionBrowse(true); return; }
    if (SPIN.lowerTimer) { spinCancelLower(); window.Repaint(); return; }
    if (!SPIN.cue && fb.IsPlaying && !fb.IsPaused) { fb.PlayOrPause(); return; }
    spinLower(()=>{
        const cue=SPIN.cue;
        if (!cue) { if (fb.IsPaused) fb.PlayOrPause(); return; }
        if (cue.snapshot) spinStartRow(cue.snapshot,cue.index);
        else if (cue.album) playAlbum(cue.index,cue.album);
        else if (cue.pl>=0 && cue.pl<plman.PlaylistCount) {
            const list=plman.GetPlaylistItems(cue.pl);
            if (cue.index<list.Count && sameQueuedTrack(cue.handle,list[cue.index]))
                startArchivePlayback(cue.pl,cue.index,false);
        }
    });
}
function spinSkip(step) {
    if (!SPIN.cue && !fb.IsPlaying) return;
    spinCancelLower();
    let cue=SPIN.cue;
    if (!cue && !fb.IsPaused) {
        fb.PlayOrPause();
        spinLower(()=>step<0 ? fb.Prev() : fb.Next());
        return;
    }
    if (!cue) {
        const snapshot=plman.GetPlaybackQueueContents();
        if (step>0 && snapshot.length) {
            cue={snapshot,list:snapshot.map(q=>q.Handle),count:snapshot.length,index:-1};
        } else {
            const loc=plman.GetPlayingItemLocation();
            if (loc.IsValid) {
                const pl=loc.PlaylistIndex,list=plman.GetPlaylistItems(pl);
                cue={pl,list,count:list.Count,index:loc.PlaylistItemIndex};
            } else {
                const handle=fb.GetNowPlaying(), album=handle && LIB.albumMap.get(albumKey(handle));
                const list=album && albumHandles(album);
                if (!list) return;
                const index=list.Find(handle);
                if (index<0) return;
                cue={album,list,count:list.Count,index};
            }
        }
    } else if (cue.snapshot && cue.index===0 && step<0) {
        SPIN.cue=null; window.Repaint(); return;
    }
    const i=clamp(cue.index+step,0,cue.count-1);
    if (i!==cue.index) spinSetCue(cue,i);
}
function spinArmPose() {
    if (!SPIN.cue && !fb.IsPlaying) return "park";
    if (SPIN.lowerTimer) return performance.now()-SPIN.lowerAt<125 ? "hover-groove" : "lower-groove";
    return SPIN.cue || fb.IsPaused ? "hover-groove" : "groove";
}

function spinArmLine(arm,g,rotate) {
    // Older asset packs only exported the mechanical pivot and the stylus.
    const line=arm.wand || [vinylMix(arm.pivot,arm.tip,-.23),vinylMix(arm.pivot,arm.tip,.93),arm.tip];
    SPIN.arm=line.map(p=>vinylPoint(rotate ? rotate(p) : p,g,true));
}

function spinRefreshQueue() {
    SPIN.entries=plman.GetPlaybackQueueContents();
    SPIN.titles.clear(); SPIN.selected=-1;
    if (SPIN.press?.snapshot) SPIN.press=null;
}
function spinQueueMatches(snapshot) {
    const entries=plman.GetPlaybackQueueContents();
    return entries.length===snapshot.length && entries.every((q,i)=>sameQueueEntry(q,snapshot[i]));
}
function spinStartRow(snapshot,index) {
    if (!spinQueueMatches(snapshot)) return;
    if (index && !moveQueuedTrack(snapshot,index,0)) return;
    if (fb.IsPlaying) fb.Next(); else fb.Play();
}
function spinPlayRow(index) {
    const snapshot=SPIN.entries;
    if (!snapshot[index]) return;
    if (fb.IsPlaying && !fb.IsPaused) fb.PlayOrPause();
    spinLower(()=>spinStartRow(snapshot,index));
}

function spinText(gr,value,x,y,w,h,px,color,weight=500,flags=DT_SINGLE) {
    if (w<=0 || h<=0) return;
    gr.DrawText(String(value || ""),fontFor(String(value || ""),Math.max(1,Math.round(px/SCALE)),weight),color,x,y,w,h,flags|DT_ELLIPSIS);
}
function spinSeekable() {
    return !SPIN.cue && fb.IsPlaying && fb.IsSeekable!==false && Number.isFinite(fb.PlaybackLength) && fb.PlaybackLength>0;
}
function spinGlass(gr,quad,g,draw) {
    // Mount each LCD at the projected fascia centre. The glass, lettering and
    // scrub target follow the same transform as the plinth.
    const center=vinylPoint(vinylMix(quad[0],quad[2],.5),g,true);
    const u=crateDelta(quad[1],quad[0]).map(n=>n*g.screenK*.69);
    const v=crateDelta(quad[3],quad[0]).map(n=>n*g.screenK*.58);
    const a=center.map((n,i)=>n-(u[i]+v[i])*.5);
    const width=Math.hypot(...u), height=Math.abs(crateCross(u,v))/width;
    gr.SetTransform(new Float32Array([u[0]/width,u[1]/width,v[0]/height,v[1]/height,...a]));
    const border=clamp(height*.12,1.25,dp(2.5));
    gr.FillSolidRect(-border,-border,width+2*border,height+2*border,0xffffffff);
    gr.FillSolidRect(0,0,width,height,0xff203032);
    draw(width,height,a,u,v);
    gr.ResetTransform();
}
function spinDisplays(gr,g,interactive) {
    const glass=g.hardware.glass;
    if (!glass) return;
    const cue=SPIN.cue, info=cue?.info || T.info || {};
    const duration=cue ? (cue.online ? cue.list[cue.index].ms/1000 : cue.handle?.Length) : fb.PlaybackLength;
    const seekable=spinSeekable();
    const elapsed=cue ? 0 : SPIN.press?.id==="spin-seek" ? SPIN.press.value : fb.PlaybackTime;
    const current=!!cue || fb.IsPlaying;
    spinGlass(gr,glass.track,g,(w,h,origin,u,v)=>{
        const pad=Math.max(2,h*.12), px=clamp(h*.45,dp(5),dp(10));
        const time=duration>0 ? fmtTime(elapsed)+" / "+fmtTime(duration) : "";
        const title=current ? info.title || "" : "Choose a record";
        const timeW=time ? gr.CalcTextWidth(time,fontFor(time,Math.max(1,Math.round(px/SCALE)),500),true)+pad : 0;
        gr.PushClip(0,0,w,h);
        spinText(gr,title,pad,0,w-timeW-2*pad,h*.63,px,0xffc8f1df,600);
        if (timeW) spinText(gr,time,w-timeW-pad,0,timeW,h*.63,px,0xffb2cdc3);
        const railY=h*.76, length=w-2*pad, railH=Math.max(1,h*.085);
        gr.FillSolidRect(pad,railY,length,railH,0xff58726e);
        if (seekable && length>0) {
            const position=clamp(elapsed/duration,0,1), cursor=pad+position*length;
            gr.FillSolidRect(pad,railY,position*length,railH,0xffc0eedc);
            gr.FillSolidRect(cursor-railH,railY-railH*.8,2*railH,railH*2.6,0xffffd398);
            if (interactive) {
                const at=(x,y)=>origin.map((n,i)=>n+u[i]*x/w+v[i]*y/h);
                // Extend the target below the glass for easier scrubbing on small panels.
                const top=h*.48, bottom=Math.max(h,top+dp(13));
                hits.polygon("spin-seek",[at(0,top),at(w,top),at(w,bottom),at(0,bottom)],
                    {origin:at(pad,0),u:u.map(n=>n*length/w),v});
            }
        }
        gr.PopClip();
    });
    spinGlass(gr,glass.format,g,(w,h)=>{
        const resolution=[info.bits && info.lossless ? info.bits+" bit" : info.bitrate ? info.bitrate+" kbps" : "",
            info.rate ? info.rate/1000+" kHz" : ""].filter(Boolean).join(" / ");
        const value=current ? [info.codec,resolution].filter(Boolean).join("  \u00b7  ") : "\u2014";
        const pad=Math.max(2,h*.13);
        gr.PushClip(0,0,w,h);
        spinFormatText(gr,value,{x:pad,w:w-2*pad},0,h,clamp(h*.42,dp(5),dp(10)));
        gr.PopClip();
    });
}
function spinSeekValue(press,x,y) {
    const {origin,u,v}=press.data;
    return clamp(crateCross(crateDelta([x,y],origin),v)/crateCross(u,v),0,1)*press.duration;
}
function spinFormatText(gr,value,face,y,h,px) {
    let size=Math.max(1,Math.floor(px/SCALE));
    let f=fontFor(value,size,600);
    const measured=gr.CalcTextWidth(value,f,true);
    if (measured+2>face.w) {
        size=Math.max(1,Math.floor(size*(face.w-2)/measured));
        f=fontFor(value,size,600);
    }
    gr.DrawText(value,f,0xffffcb85,face.x,y,face.w,h,DT_SINGLE);
}
function spinQueueOpen(open) {
    SPIN.drawer.to=open ? 1 : 0;
    if (REDUCE_MOTION) SPIN.drawer.x=SPIN.drawer.to;
    clock.wake(); window.Repaint();
}
function spinDrawBoard(gr,layout) {
    const state=SPIN, slide=state.drawer.x, {edge,line,header,pad,minY}=layout;
    const w=Math.min(dp(380),W*.60), x=lerp(W,W-w-edge,clamp(slide,0,1));
    const count=state.entries.length;
    const capacity=clamp(Math.floor((H-edge-minY-header-pad)/line),1,10);
    const n=clamp(count,1,capacity);
    const h=header+n*line+pad, y=H-edge-h, top=y+header;
    const faceW=w-2*pad, left=x+pad;
    const rect={x,y,w,h};
    state.first=clamp(state.first,0,Math.max(0,count-n));
    state.board={rect,top,line,n,travel:w+edge};
    const ink=0xffc8f1df, faint=0xff8fa7a0, trim=0xff54605d, accent=0xffffcb85;
    const compact=spinCompact(), oldWidth=Math.min(W*(compact ? .41 : .205),H*(compact ? .265 : .49));
    const oldLine=oldWidth*(747/645)*.75677/7.3;
    const px=clamp(oldLine*.52*.60,dp(10),dp(12));
    gr.FillSolidRect(x-dp(4),y+dp(5),w+dp(4),h,0x7c100d0c);
    gr.FillSolidRect(x,y,w,h,0xff353e3d); box(gr,x,y,w,h,trim);
    gr.FillSolidRect(x+dp(5),y+dp(5),w-dp(10),h-dp(10),0xff1a2424);
    hits.add("spin-board",x,y,w,h);
    if (slide>.02) {
        spinText(gr,"QUEUE / "+count,left,y,faceW,header,Math.max(px,dp(12)),ink,700);
        if (!count) spinText(gr,"Queue is empty",left,top,faceW,line,px,faint);
        for (let j=0;j<n && state.first+j<count;j++) {
            const i=state.first+j, ry=top+j*line, grip=Math.min(line,faceW*.19);
            if (!state.titles.has(i)) state.titles.set(i,TF_TITLE.EvalWithMetadb(state.entries[i].Handle));
            if (i===state.selected) gr.FillSolidRect(left,ry,faceW,line,0xff324444);
            gr.FillSolidRect(left,ry,faceW,1,0xff435553);
            const gripX=left+grip/2, cy=ry+line/2, a=Math.min(dp(6),grip*.24);
            for (const k of [-1,0,1]) gr.DrawLine(gripX-a,cy+k*dp(3),gripX+a,cy+k*dp(3),1,faint);
            spinText(gr,state.titles.get(i),left+grip,ry,faceW-2*grip,line,px,ink);
            const cx=left+faceW-grip/2, cross=dp(4);
            gr.DrawLine(cx-cross,cy-cross,cx+cross,cy+cross,1.4,faint);
            gr.DrawLine(cx-cross,cy+cross,cx+cross,cy-cross,1.4,faint);
            if (state.drawer.to) {
                hits.add("spin-row",left,ry,faceW,line,i);
                hits.add("spin-grip",left,ry,grip,line,i);
                hits.add("spin-remove",left+faceW-grip,ry,grip,line,i);
            }
        }
        const slot=state.press?.slot;
        if (Number.isInteger(slot)) gr.FillSolidRect(left,top+(slot-state.first)*line,faceW,dp(2),accent);
    }
    const tw=dp(66), th=dp(39), tx=x-tw, ty=H-edge-th;
    gr.FillSolidRect(tx,ty,tw+dp(4),th,0xff303a37);
    box(gr,tx,ty,tw+dp(4),th,trim);
    for (let i=0;i<5;i++) gr.FillSolidRect(tx+dp(5+i*2),ty+dp(5),1,th-dp(10),i%2 ? 0xff5a645a : 0xff49534d);
    spinText(gr,slide<.5 ? "QUEUE" : "\u203a",tx+dp(16),ty,tw-dp(18),th,dp(slide<.5 ? 10 : 18),accent,600,DT_CENTER_SINGLE);
    hits.add("spin-tab",tx,ty,tw+dp(4),th);
}
function spinDraw(gr,g,interactive) {
    const a=g.hardware,play=!SPIN.cue && fb.IsPlaying && !fb.IsPaused;
    for (const id of ["prev","toggle","next"]) {
        const face=a[id];
        const quad=Array.isArray(face[0]) && face.map(p=>vinylPoint(p,g,true));
        const [x,y]=quad ? vinylMix(quad[0],quad[2],.5) : vinylPoint(face,g,true);
        const size=quad ? Math.min(Math.hypot(...crateDelta(quad[1],quad[0])),Math.hypot(...crateDelta(quad[3],quad[0]))) : 39*g.k;
        icon(gr,id==="toggle" ? (play ? "pause" : "play") : id,x,y,Math.max(4,size*.59/SCALE),0xffffebcf);
        if (interactive) {
            if (quad) hits.polygon("spin-"+id,quad);
            else hits.add("spin-"+id,x-39*g.k,y-26*g.k,78*g.k,52*g.k);
        }
    }
    const endpoints=a.volume.map(p=>vinylPoint(p,g,true));
    SPIN.fader=endpoints;
    const pos=vol2pos(fb.Volume), xy=vinylMix(...a.volume,pos);
    vinylBlit(gr,a.knob,g.dx+(xy[0]-a.knobCenter[0])*g.k,g.dy+(xy[1]-a.knobCenter[1])*g.k,g.k);
    const [[lx,ly]]=endpoints, pad=Math.max(dp(7),18*g.k);
    if (interactive) hits.segment("spin-volume",endpoints[0],endpoints[1],pad);
    if (SPIN.press?.id==="spin-volume") spinText(gr,fb.Volume.toFixed(1)+" dB",lx-pad,ly+pad,dp(85),dp(22),dp(12),0xffffffff);
    const radius=Math.max(dp(8),18*g.k), arm=SPIN.arm;
    if (interactive && arm) {
        hits.segment("spin-needle",arm[0],arm[1],radius);
        hits.segment("spin-needle",arm[1],arm[2],radius);
    }
    spinDisplays(gr,g,interactive);
}
function spinVolume(x,y) {
    const [[x0,y0],[x1,y1]]=SPIN.fader, dx=x1-x0,dy=y1-y0;
    const pos=clamp(((x-x0)*dx+(y-y0)*dy)/(dx*dx+dy*dy),0,1);
    fb.Volume=pos2vol(pos);
}
function spinDown(x,y) {
    const hit=hits.at(x,y);
    SPIN.pointer={x,y}; SPIN.press=null;
    if (immersionGesture(x,y,hit)) return;
    if (!hit) return;
    SPIN.press={...hit,downX:x,drawerAt:SPIN.drawer.x,snapshot:
        hit.id==="spin-grip" || hit.id==="spin-remove" ? SPIN.entries : null};
    if (hit.id==="spin-seek") {
        SPIN.press.duration=fb.PlaybackLength;
        SPIN.press.value=spinSeekValue(SPIN.press,x,y);
        window.Repaint();
    }
    if (hit.id==="spin-volume") spinVolume(x,y);
}
function spinMove(x,y,mask) {
    SPIN.pointer={x,y};
    if (immersionDrag(x,y,!(mask&1),!(mask&1))) { window.SetCursor(32649); return; }
    const hit=hits.at(x,y), sleeve=hit?.id==="imm-sleeve" ? hit : null;
    if (sleeve?.data!==SPIN.hover?.data) { SPIN.hover=sleeve; window.Repaint(); }
    window.SetCursor(hit ? 32649 : 32512);
    const press=SPIN.press;
    if (!press) return;
    if (!(mask&1)) { spinCancelPress(); return; }
    if (press.id==="spin-tab") {
        const dx=press.downX-x;
        press.pulled=press.pulled || Math.abs(dx)>dp(5);
        if (press.pulled) {
            SPIN.drawer.x=clamp(press.drawerAt+dx/Math.max(1,SPIN.board.travel),0,1);
            SPIN.drawer.v=0;
        }
    }
    if (press.id==="spin-volume") spinVolume(x,y);
    if (press.id==="spin-seek") press.value=spinSeekValue(press,x,y);
    if (press.id==="spin-grip") {
        const {top,line,n,rect}=SPIN.board;
        press.slot=x>=rect.x && x<=rect.x+rect.w && y>=top-line/2 && y<=top+line*(n+.5)
            ? clamp(SPIN.first+Math.round((y-top)/line),SPIN.first,Math.min(SPIN.entries.length,SPIN.first+n)) : null;
    }
    window.Repaint();
}
function spinCancelPress() {
    const press=SPIN.press;
    SPIN.press=null;
    if (press?.id==="spin-tab" && press.pulled) spinQueueOpen(SPIN.drawer.x>.5);
    else if (press?.id==="spin-grip" || press?.id==="spin-seek") window.Repaint();
}
function spinUp(hit,x,y) {
    const press=SPIN.press;
    SPIN.press=null;
    if (!press) return;
    if (press.id==="spin-seek") {
        if (spinSeekable() && fb.PlaybackLength===press.duration) fb.PlaybackTime=spinSeekValue(press,x,y);
    } else if (press.id==="spin-tab" && press.pulled) {
        spinQueueOpen(Math.abs(SPIN.drawer.x-press.drawerAt)>.10 ? SPIN.drawer.x>press.drawerAt : SPIN.drawer.to===1);
    } else if (press.id==="spin-grip" && Number.isInteger(press.slot)) {
        moveQueuedTrack(press.snapshot,press.data,press.slot>press.data ? press.slot-1 : press.slot);
    } else if (hit && press.id===hit.id && (press.data===hit.data ||
        (hit.id==="imm-enqueue" && sameQueuedTrack(press.data,hit.data)))) {
        switch (hit.id) {
            case "spinning-fullscreen": vinylFullscreen(!VPLAYER.fullscreen); break;
            case "spin-toggle": case "spin-needle": spinToggle(); break;
            case "spin-prev": spinSkip(-1); break;
            case "spin-next": spinSkip(1); break;
            case "spin-row": SPIN.selected=hit.data; break;
            case "spin-tab": spinQueueOpen(!SPIN.drawer.to); break;
            case "spin-remove":
                if (spinQueueMatches(press.snapshot)) plman.RemoveItemsFromPlaybackQueue([hit.data]);
                break;
            default: immersionAction(hit);
        }
    }
    window.Repaint();
}
function spinWheel(step) {
    const p=SPIN.pointer,r=SPIN.board?.rect;
    if (!SPIN.drawer.to || !p || !r || p.x<r.x || p.x>r.x+r.w || p.y<r.y || p.y>r.y+r.h) return false;
    SPIN.first=clamp(SPIN.first-step,0,Math.max(0,SPIN.entries.length-SPIN.board.n));
    if (SPIN.press?.id==="spin-grip") spinMove(p.x,p.y,1);
    window.Repaint(); return true;
}
