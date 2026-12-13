import test from 'node:test'
import assert from 'node:assert/strict'
import {kits} from '../src/sign-kits.js'
import {roadSigns,signAt,signPocket,mountingHeight} from '../src/sign-sites.js'
import {roadPoint,STAGE,heading,curve,tunnels,ranges,RAIL} from '../src/route.js'
import {erect} from '../src/placards.js'

test('One warning per tunnel and a named direction board precede every destination',()=>{
  assert.equal(new Set(roadSigns.map(s=>s.d)).size,roadSigns.length)
  assert(roadSigns.length>400)
  const boards=kind=>roadSigns.filter(o=>o.boards[0].kind===kind)
  assert.equal(boards('direction').length,6)
  assert.equal(boards('tunnel').length,tunnels.length)
  for(const [i,s] of boards('direction').entries()){
    const lead=(i+1)*STAGE-s.d
    assert(lead>42&&lead<473)
    assert.equal(s.boards[0].cell,i+9)
  }
  for(const [i,s] of boards('tunnel').entries()){
    const lead=tunnels[i][0]-s.d
    assert(lead>=68&&lead<216)
  }
  for(const s of roadSigns){
    assert.equal(signAt(s.d),s)
    assert.equal(s.d%2,0)
    assert(!ranges(s.d,tunnels))
    assert(Number.isFinite(mountingHeight(s,0)))
    assert(signPocket(s.d,s.x,.1,.1)>0)
    assert.equal(signPocket(s.d,100,.1,.1),0)
    if(s.boards[0].kind==='chevron'){
      assert.equal(s.boards[0].cell,s.side<0?1:0)
      if(s.d>56)assert(s.side*curve(s.d+3)<0)
    }
    for(const b of s.boards)assert(b.h-kits[b.kind].h/2>1)
    if(s.boards.length===2){
      const [a,b]=s.boards
      assert(a.h-b.h>(kits[a.kind].h+kits[b.kind].h)*.5)
    }
  }
})
test('Folded high-detail signs have forward foil, safe atlas margins and the same face at distance',()=>{
  for(const s of roadSigns){
    const p=roadPoint(s.d,s.x),eye=roadPoint(s.d-30,1.48)
    const vx=eye.x-p.x,vz=eye.z-p.z
    assert((vz*Math.cos(s.yaw)-vx*Math.sin(s.yaw))/Math.hypot(vx,vz)>.78)
    const sign={pos:[],idx:[],detail:[],materials:[],
      vertex(pos,u,v,tone){
        this.pos.push(...pos.toArray())
        this.materials.push(tone[2])
        if(!tone[2])assert(u>0&&u<1&&v>0&&v<1)
      }}
    erect(sign,s)
    assert(sign.idx.length>0&&sign.detail.length>0)
    for(const i of sign.detail)assert(sign.materials[i]!==0)
    const a=heading(s.d)
    let front=0
    for(let i=0;i<sign.idx.length;i+=3){
      const at=sign.idx[i]
      if(sign.materials[at]!==0)continue
      const j=at*3
      front++
      const x=sign.pos[j]-p.x,z=sign.pos[j+2]-p.z
      assert(Math.abs(x*Math.sin(s.yaw)-z*Math.cos(s.yaw))<.003)
      assert(Math.abs(s.x+x*Math.cos(a)+z*Math.sin(a))>RAIL-.22)
    }
    assert(front>=2)
  }
})
