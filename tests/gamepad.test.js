import test from 'node:test'
import assert from 'node:assert/strict'
import {STANDARD_PAD,PLAYSTATION_USB_PAD,layoutForGamepad,menuButtonCode,buttonValue,axisValue,applyDeadzone} from '../src/gamepad.js'

test('standard-mapped controllers keep the existing Xbox-style layout',()=>{
  assert.equal(layoutForGamepad({mapping:'standard'}),STANDARD_PAD)
  assert.equal(STANDARD_PAD.handbrakeButton,0)
  assert.equal(STANDARD_PAD.throttleButton,7)
  assert.equal(STANDARD_PAD.brakeButton,6)
})

test('unmapped USB adapters use the PlayStation button layout',()=>{
  assert.equal(layoutForGamepad({mapping:''}),PLAYSTATION_USB_PAD)
  assert.equal(PLAYSTATION_USB_PAD.handbrakeButton,1)
  assert.equal(PLAYSTATION_USB_PAD.paddleDownButton,4)
  assert.equal(PLAYSTATION_USB_PAD.paddleUpButton,5)
  assert.equal(PLAYSTATION_USB_PAD.buttons[0],'KeyR')
  assert.equal(PLAYSTATION_USB_PAD.buttons[2],'Escape')
  assert.equal(PLAYSTATION_USB_PAD.buttons[3],'KeyC')
})

test('button values support numeric and GamepadButton representations',()=>{
  assert.equal(buttonValue({buttons:[{pressed:true,value:.7}]},0),.7)
  assert.equal(buttonValue({buttons:[{pressed:true}]},0),1)
  assert.equal(buttonValue({buttons:[2,-1]},0),1)
  assert.equal(buttonValue({buttons:[2,-1]},1),0)
  assert.equal(buttonValue({buttons:[]},4),0)
})

test('axis values are finite and clamped to the Gamepad range',()=>{
  assert.equal(axisValue({axes:[.4,-.7]},0),.4)
  assert.equal(axisValue({axes:[.4,-.7]},1),-.7)
  assert.equal(axisValue({axes:[4]},0),1)
  assert.equal(axisValue({axes:[NaN]},0),0)
  assert.equal(axisValue({axes:[]},2),0)
})

test('controller layout preference can force PlayStation or standard mappings',()=>{
  assert.equal(layoutForGamepad({mapping:'standard'},0),STANDARD_PAD)
  assert.equal(layoutForGamepad({mapping:''},0),PLAYSTATION_USB_PAD)
  assert.equal(layoutForGamepad({mapping:'standard'},1),PLAYSTATION_USB_PAD)
  assert.equal(layoutForGamepad({mapping:''},2),STANDARD_PAD)
})

test('steering deadzone removes drift and sensitivity shapes the response',()=>{
  assert.equal(applyDeadzone(.05,.08,1),0)
  assert.equal(applyDeadzone(-.05,.08,1),0)
  assert.equal(applyDeadzone(1,.08,1),1)
  assert.equal(applyDeadzone(-1,.08,1),-1)
  assert.equal(applyDeadzone(NaN,.08,1),0)
  assert.ok(applyDeadzone(.5,.08,1.25)>applyDeadzone(.5,.08,.75))
})

test('PlayStation USB controllers use Cross to select and Circle to go back in menus',()=>{
  const pad={mapping:''}
  assert.equal(menuButtonCode(pad,1,0),'Enter')
  assert.equal(menuButtonCode(pad,2,0),'Escape')
  assert.equal(menuButtonCode(pad,12,0),'ArrowUp')
  assert.equal(menuButtonCode(pad,13,0),'ArrowDown')
  assert.equal(menuButtonCode(pad,14,0),'ArrowLeft')
  assert.equal(menuButtonCode(pad,15,0),'ArrowRight')
  assert.equal(menuButtonCode(pad,4,0),'KeyQ')
  assert.equal(menuButtonCode(pad,5,0),'KeyE')
})

test('standard-mapped controllers use A to select and B to go back in menus',()=>{
  const pad={mapping:'standard'}
  assert.equal(menuButtonCode(pad,0,0),'Enter')
  assert.equal(menuButtonCode(pad,1,0),'Escape')
  assert.equal(menuButtonCode(pad,12,0),'ArrowUp')
  assert.equal(menuButtonCode(pad,15,0),'ArrowRight')
})

test('forced PlayStation layout keeps PlayStation menu navigation on standard-mapped pads',()=>{
  const pad={mapping:'standard'}
  assert.equal(menuButtonCode(pad,1,1),'Enter')
  assert.equal(menuButtonCode(pad,2,1),'Escape')
})
