import {
  ACTIVE_SCALE, HIDDEN_OPACITY, MAX_OFFSET, MOUSE, ORBIT, VISIBLE_COUNT,
} from './themePickerConfig'

export const clampOffset = value => Math.max(0, Math.min(MAX_OFFSET, value))
export const initialOffset = activeIndex => clampOffset(activeIndex - 1)

export function mouseOffset(dx, dy) {
  const distance = Math.sqrt(dx * dx + dy * dy)
  if (distance < MOUSE.minRadius || distance > MOUSE.maxRadius) return null

  let angle = Math.atan2(dy, dx) * (180 / Math.PI)
  if (angle < 0) angle += 360
  if (angle < 90) angle = MOUSE.maxAngle
  else if (angle < 130) angle = MOUSE.minAngle

  const clamped = Math.max(MOUSE.minAngle, Math.min(MOUSE.maxAngle, angle))
  return ((clamped - MOUSE.minAngle) / (MOUSE.maxAngle - MOUSE.minAngle)) * MAX_OFFSET
}

export function swatchGeometry(index, offset, active) {
  const position = index - offset
  const last = VISIBLE_COUNT - 1
  const angle = ORBIT.start + position * (ORBIT.end - ORBIT.start) / last
  const radians = angle * Math.PI / 180
  const outside = Math.max(0, -position, position - last)
  const opacity = Math.max(0, 1 - outside / ORBIT.buffer)
  return {
    x: ORBIT.radius * Math.cos(radians),
    y: ORBIT.radius * Math.sin(radians),
    opacity,
    scale: opacity > 0 ? (0.7 + opacity * 0.3) * (active ? ACTIVE_SCALE : 1) : 0,
    isHidden: opacity <= HIDDEN_OPACITY,
    canHover: opacity > 0.3,
    zIndex: active ? 100 : 50 - Math.round(Math.abs(position) * 10),
  }
}
