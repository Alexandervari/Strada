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

export function layoutForGamepad(pad){
  return pad?.mapping==='standard'?STANDARD_PAD:PLAYSTATION_USB_PAD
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
