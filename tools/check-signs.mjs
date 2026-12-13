// Geometric visibility check only. No drawing or browser needed.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {roadSigns} from '../src/sign-sites.js'
import {kits} from '../src/sign-kits.js'
import {roadPoint,CHUNK} from '../src/route.js'
import {corridor} from '../src/road.js'
import {STRIDE,scatter} from '../src/scatter.js'
import {habitatData} from '../src/nature.js'
import {pietraData} from '../src/pietra.js'
import {falesiaData} from '../src/falesia.js'

globalThis.fetch=async p=>new Response(await readFile(new URL('../public/'+p,import.meta.url)))
const habitat=await habitatData()
const scree=await pietraData(),frost=await falesiaData()
for(const g of frost){
  const pos=g.attributes.position,h=g.attributes.erosion
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,pos.getX(i)+h.getX(i),pos.getY(i)+h.getY(i),pos.getZ(i)+h.getZ(i))
  g.computeBoundingSphere()
}
const solid=new T.MeshBasicMaterial({side:T.DoubleSide}),foil=new T.MeshBasicMaterial({side:T.FrontSide})
const materials={road:solid,hard:solid,hill:solid,stream:solid,sign:foil}
const memory=new Map()
function load(index){
  if(memory.has(index))return memory.get(index)
  const g=corridor(index*CHUNK,materials)
  const list=g.children.slice()
  const records=scatter(index)
  for(let i=0;i<records.length;i+=STRIDE){
    const type=records[i+19]
    if(type>10&&(type<27||type>30))continue
    const m=new T.Mesh(type>=27?scree[type-27]:type>=5?frost[type-5]:habitat[type],solid)
    m.matrixWorld.fromArray(records,i)
    m.matrixWorld.elements[3]=m.matrixWorld.elements[7]=m.matrixWorld.elements[11]=0
    m.name=(type<5?'tree':'rock')+'-'+type
    list.push(m)
  }
  for(const key of memory.keys())if(key<index-3)memory.delete(key)
  memory.set(index,list)
  return list
}
const counts={},issues=[]
const ray=new T.Raycaster()
const stops=process.argv.includes('long')?[18,30,44]:[18]
let n=0,blocking=0,behind=0,unseen=0
for(const site of roadSigns){
  const at=Math.floor(site.d/CHUNK)
  const objects=[...load(at-1),...load(at),...load(at+1)]
  const signs=objects.filter(o=>o.name==='sign')
  const obstruction=objects.filter(o=>o.name!=='sign')
  for(const step of stops){
    const eye=roadPoint(site.d-step,1.48,1.154)
    const result={}
    for(const face of site.boards){
      const shape=kits[face.kind]
      for(const [x,y] of [[0,0],[0,.237],[0,-.254],[.233,-.23],[-.233,-.23]]){
        const target=roadPoint(site.d,site.x,face.h+y*shape.h)
        target.x+=x*shape.w*Math.cos(site.yaw)
        target.z+=x*shape.w*Math.sin(site.yaw)
        const len=eye.distanceTo(target)
        ray.set(eye,target.sub(eye).normalize())
        ray.far=len+.055
        const hits=ray.intersectObjects(signs,false)
        const first=hits[0]
        if(!first){unseen++;result.missing=true;continue}
        const zone=first.object.geometry.attributes.tone.getZ(first.face.a)
        if(zone||Math.abs(first.distance-len)>.016){
          behind++
          result.foil=[zone,first.distance-len]
        }
        ray.far=len-.025
        const top=ray.intersectObjects(obstruction,false).find(hit=>{
          if(!hit.object.name.startsWith('tree'))return true
          return hit.object.geometry.attributes.info.getX(hit.face.a)<.5
        })
        if(top){
          const name=top.object.name
          counts[name]=(counts[name]||0)+1
          result[name]=(result[name]||0)+1
          blocking++
        }
        n++
      }
    }
    if(Object.keys(result).length)issues.push([site.d,site.side,step,site.boards[0].kind,result])
  }
}
console.log({sites:roadSigns.length,n,blocking,behind,unseen,counts})
if(issues.length)console.log(JSON.stringify(issues.slice(0,35)))
assert.equal(unseen,0)
assert.equal(behind,0)
assert.equal(blocking,0)
