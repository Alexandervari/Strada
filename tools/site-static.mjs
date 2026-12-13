// Static hosting assembly. Keep the public checkout separate from art
// sources, local profiles, film files, captures and development utilities.
import {readFile,mkdir,writeFile,copyFile,readdir,unlink,stat} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {buildPacks} from './site-packs.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const input=path.resolve(root,'dist')
const project=path.resolve(root,'sites',process.argv[3]==='preview'?'strada-passo-sera':'strada-release')
const manifest=JSON.parse(await readFile(path.join(project,'.openai','hosting.json'),'utf8'))
assert.equal(manifest.static.directory,'dist')
assert(manifest.project_id)
const dist=path.resolve(project,'dist')
const url=new URL(process.argv[2])
assert(url.hostname.endsWith('.chatgpt.site')&&url.protocol==='https:'&&url.pathname==='/')
await mkdir(dist,{recursive:true})
const html=await readFile(path.join(input,'index.html'),'utf8')
const license=await readFile(path.join(root,'node_modules','three','LICENSE'),'utf8')
const {manifest:packs,content,markup}=await buildPacks(input)
const lines=[
  ...markup,
  '<meta name="description" content="Take the wheel on a 24 km drive from an alpine lake to the Italian coast. Three sports cars, six stages, time trials and racing.">',
  '<meta property="og:type" content="website">',
  '<meta property="og:title" content="Strada — Passo Sera">',
  '<meta property="og:description" content="Drive the 24 km mountain road to Punta Stella in your browser.">',
  '<meta property="og:url" content="'+url.origin+'/">',
  '<meta property="og:image" content="'+url.origin+'/strada.png">',
  '<meta property="og:image:width" content="1440">',
  '<meta property="og:image:height" content="810">',
  '<meta property="og:image:alt" content="Corsa 6S in the morning light on the forest road">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<!-- Three.js\n'+license+'\n-->'
]
const page=html.replace('</head>','  '+lines.join('\n  ')+'\n</head>')
assert(page.includes('<canvas id="world"')&&page.includes('og:image'))
const keep=new Set()
for(const dir of ['assets','models','sound','surface','plates']){
  await mkdir(path.join(dist,dir),{recursive:true})
  const names=await readdir(path.join(input,dir))
  for(const name of names){
    assert(/^[a-zA-Z0-9_-]+\.(bin|car|webp|png|mp3|js|css)$/.test(name),name)
    if(dir==='assets')assert(page.includes('./assets/'+name))
    const file=path.join(dir,name)
    assert((await stat(path.join(input,file))).size<24*1024*1024)
    if(packs.files[dir+'/'+name])continue
    keep.add(file)
    await copyFile(path.join(input,file),path.join(dist,file))
  }
}
for(const [file,bytes] of content){
  keep.add(path.normalize(file))
  await writeFile(path.join(dist,file),bytes)
}
// Remove only superseded build artifacts in this checkout's staged site.
for(const name of await readdir(path.join(dist,'models'))){
  const key=path.join('models',name)
  if(keep.has(key))continue
  if(!packs.files['models/'+name]&&!/^set-[a-z]+-[a-f0-9]{16}\.bin$/.test(name))continue
  await unlink(path.join(dist,key))
}
await copyFile(path.join(root,'media','Strada.png'),path.join(dist,'strada.png'))
await writeFile(path.join(dist,'index.html'),page)
for(const name of await readdir(path.join(dist,'assets'))){
  const key=path.join('assets',name)
  if(keep.has(key))continue
  assert(/^index-[a-zA-Z0-9_-]+\.(css|js)$/.test(name),name)
  await unlink(path.join(dist,key))
}
await writeFile(path.join(project,'.gitattributes'),'* -text\n')
console.log('Prepared',keep.size+2,'static files')
