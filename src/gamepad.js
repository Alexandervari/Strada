export const STANDARD_PAD={
  buttons:['Space','Escape','KeyR','KeyC',null,null,null,null,'KeyP','Escape','KeyV',null,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight'],
  steeringAxis:0,
  lookAxis:2,
  brakeButton:6,
  throttleButton:7,
  backAxis:3,
  handbrakeButton:0,
  paddleDownButton:4,
  paddleUpButton:5
}

export const PLAYSTATION_USB_PAD={
  buttons:['KeyR','Space','Escape','KeyC','KeyZ','KeyX',null,null,'KeyP','Escape','KeyV',null,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight'],
  steeringAxis:0,
  lookAxis:2,
  brakeButton:6,
  throttleButton:7,
  backAxis:3,
  handbrakeButton:1,
  paddleDownButton:4,
  paddleUpButton:5
}

export function layoutForGamepad(pad,preference=0){
  if(preference===1)return PLAYSTATION_USB_PAD
  if(preference===2)return STANDARD_PAD
  return pad?.mapping==='standard'?STANDARD_PAD:PLAYSTATION_USB_PAD
}

export const DEADZONE_LEVELS=[.04,.06,.08,.10,.12,.16,.20]
export const SENSITIVITY_LEVELS=[.75,.9,1,1.1,1.25]

export function applyDeadzone(value,deadzone=.08,sensitivity=1){
  if(!Number.isFinite(value))return 0
  const magnitude=Math.max(0,Math.min(1,(Math.abs(value)-deadzone)/(1-deadzone)))
  if(!magnitude)return 0
  return Math.sign(value)*Math.pow(magnitude,1/sensitivity)
}

export function buttonValue(pad,index){
  const button=pad?.buttons?.[index]
  if(typeof button==='number')return Number.isFinite(button)?Math.max(0,Math.min(1,button)):0
  if(Number.isFinite(button?.value))return Math.max(0,Math.min(1,button.value))
  return button?.pressed?1:0
}

export function axisValue(pad,index){
  const value=pad?.axes?.[index]
  return Number.isFinite(value)?Math.max(-1,Math.min(1,value)):0
}

export function menuButtonCode(pad,index,preference=0){
  const layout=layoutForGamepad(pad,preference)
  if(index===12)return 'ArrowUp'
  if(index===13)return 'ArrowDown'
  if(index===14)return 'ArrowLeft'
  if(index===15)return 'ArrowRight'
  if(index===(layout===STANDARD_PAD?0:1))return 'Enter'
  if(index===(layout===STANDARD_PAD?1:2))return 'Escape'
  if(index===layout.paddleDownButton)return 'KeyQ'
  if(index===layout.paddleUpButton)return 'KeyE'
  return layout.buttons[index]??null
}
