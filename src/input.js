import {clamp} from './route.js'
import {TouchDeck} from './touch.js'
import {Feedback} from './feedback.js'
import {layoutForGamepad,menuButtonCode,buttonValue,axisValue,applyDeadzone,DEADZONE_LEVELS,SENSITIVITY_LEVELS} from './gamepad.js'

const commands={
  Escape:'pause',KeyP:'photo',KeyH:'hud',KeyC:'camera',KeyV:'pilot',
  KeyM:'sound',KeyN:'next',KeyF:'full',KeyR:'recover',KeyX:'upshift',KeyZ:'downshift'
}
const directions={
  ArrowLeft:'left',ArrowRight:'right',ArrowUp:'throttle',ArrowDown:'brake',
  KeyW:'throttle',KeyS:'brake',KeyA:'left',KeyD:'right',Space:'hand',
  KeyQ:'lookLeft',KeyE:'lookRight',KeyB:'back'
}
const menuKeys=new Set(['KeyG','Enter','Equal','Minus','NumpadAdd','NumpadSubtract'])

export class Input {
  constructor(app){
    this.app=app
    this.keys=new Set()
    this.deck=new TouchDeck(app.prefs)
    this.pressed=[]
    this.menuAxis={x:0,y:0}
    this.pad=null
    this.feedback=new Feedback()
    this.readPads=true
    this.controller=false
    this.values={turn:0,throttle:0,brake:0,hand:0,look:0,back:0}
    const unlock=()=>app.audio.start()
    addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||!app.ready||e.target?.closest?.('input,textarea,select,[contenteditable]'))return
      this.controller=false
      const code=e.code
      if(!(directions[code]||commands[code]||menuKeys.has(code)&&app.menu.page))return
      e.preventDefault()
      if(!e.repeat)unlock()
      if(app.menu.page){
        if(!e.repeat||code.startsWith('Arrow'))app.menu.key(code)
      }else if(directions[code]){
        this.keys.add(code)
      }else if(!e.repeat)app.action(commands[code])
    })
    addEventListener('keyup',e=>this.keys.delete(e.code))
    addEventListener('pointerdown',e=>{
      if(!app.ready)return
      this.controller=false
      unlock()
      const target=e.target.closest?.('[data-hold]')
      if(target&&!app.menu.page){
        e.preventDefault()
        this.deck.begin(e,target)
      }
    })
    addEventListener('pointermove',e=>this.deck.move(e),{passive:true})
    for(const ev of ['pointerup','lostpointercapture','pointercancel'])addEventListener(ev,e=>this.deck.end(e.pointerId))
    addEventListener('resize',()=>this.deck.clear())
    addEventListener('gamepaddisconnected',()=>{this.pad=null;this.pressed=[];this.menuAxis={x:0,y:0};this.feedback.attach(null)})
    addEventListener('blur',()=>this.clear())
    addEventListener('contextmenu',e=>{if(e.target.closest?.('#touch'))e.preventDefault()})
  }
  clear(){
    this.feedback.stop()
    this.keys.clear()
    this.deck.clear()
    this.menuAxis={x:0,y:0}
    this.values.turn=this.values.throttle=this.values.brake=this.values.hand=this.values.look=this.values.back=0
  }
  read(){
    const {app,values:v}=this
    const deadzone=DEADZONE_LEVELS[app.prefs.padDeadzone]??.08
    const sensitivity=SENSITIVITY_LEVELS[app.prefs.padSensitivity]??1
    const filtered=value=>applyDeadzone(value,deadzone,1)
    const calibrated=value=>applyDeadzone(value,deadzone,sensitivity)
    v.turn=v.throttle=v.brake=v.hand=v.look=v.back=0
    const apply=type=>{
      if(type==='left')v.turn--
      else if(type==='right')v.turn++
      else if(type==='lookLeft')v.look--
      else if(type==='lookRight')v.look++
      else if(type)v[type]=1
    }
    let pads
    if(this.readPads)try{pads=navigator.getGamepads?.()}catch{this.readPads=false}
    this.pad=null
    if(pads)for(const pad of pads)if(pad?.connected){
      const layout=layoutForGamepad(pad,app.prefs.padLayout)
      this.pad=pad
      for(let i=0;i<layout.buttons.length;i++){
        const active=buttonValue(pad,i)>.52
        if(active&&!this.pressed[i]){
          this.controller=true
          const code=app.menu.page?(
              app.menu.page==='photo'&&i===layout.paddleDownButton?'KeyF':
              app.menu.page==='photo'&&i===layout.paddleUpButton?'KeyG':
              menuButtonCode(pad,i,app.prefs.padLayout)
            ):app.prefs.gearbox&&i===layout.paddleDownButton?'KeyZ':
              app.prefs.gearbox&&i===layout.paddleUpButton?'KeyX':layout.buttons[i]
          if(!app.audio.ac)app.audio.start()
          if(code){
            if(app.menu.page)app.menu.key(code)
            else if(commands[code]&&!(pad.mapping==='standard'&&i===1))app.action(commands[code])
          }
        }
        this.pressed[i]=active
      }
      if(app.menu.page){
        const x=axisValue(pad,0),y=axisValue(pad,1)
        const nextX=x>.58?1:x<-.58?-1:0
        const nextY=y>.58?1:y<-.58?-1:0
        if(nextX&&nextX!==this.menuAxis.x)app.menu.key(nextX>0?'ArrowRight':'ArrowLeft')
        if(nextY&&nextY!==this.menuAxis.y)app.menu.key(nextY>0?'ArrowDown':'ArrowUp')
        this.menuAxis={x:nextX,y:nextY}
      }else{
        this.menuAxis={x:0,y:0}
        v.turn=calibrated(axisValue(pad,layout.steeringAxis))
        v.brake=filtered(buttonValue(pad,layout.brakeButton))
        v.throttle=filtered(buttonValue(pad,layout.throttleButton))
        v.hand=buttonValue(pad,layout.handbrakeButton)
        v.look=filtered(axisValue(pad,layout.lookAxis))
        v.back=(!app.prefs.gearbox&&buttonValue(pad,5)>.49)||axisValue(pad,layout.backAxis)>.69?1:0
        if(v.throttle||v.brake||v.hand||v.look||v.back||Math.abs(v.turn)>.12)this.controller=true
        if((v.throttle||v.brake)&&!app.audio.ac)app.audio.start()
      }
      break
    }
    this.feedback.attach(app.prefs.vibration&&this.controller&&!app.menu.page?this.pad:null)
    for(const code of this.keys)apply(directions[code])
    this.deck.read(v)
    v.turn=clamp(v.turn,-1,1)
    v.look=clamp(v.look,-1,1)
    return v
  }
}
