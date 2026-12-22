import { Matrix3, Vector3 } from 'three'
import { MathUtils } from './animationConstants.js'

const HUB_CLEARANCE_PHASES = Array.from({ length: 24 }, (_, index) => {
  const angle = index * Math.PI / 12
  return [Math.cos(angle), Math.sin(angle)]
})
const HUB_INNER_LIMIT_U = 0.17
const HUB_OUTER_LIMIT_U = 0.94
const FEATURED_HUB_POCKETS = [
  { u: 0.21, v: 0.12, reach: 0.072, compactExtension: 0.025 }, // Inner taper
  { u: 0.63, v: -0.64, reach: 0.055 }, // Lower pocket
]

// Sample the ribbon envelope with enough room for the spot's full wander.
function hubPocketClearance({ aPocketFrame, aWaveBias, aWaveCos, aWaveSin }, index, pixelsPerLocalY, driftPx) {
  const offset = index * 4
  const y = aPocketFrame.getX(index)
  let clearance = 0
  let visiblePhases = 0

  for (const [cos, sin] of HUB_CLEARANCE_PHASES) {
    let below = Infinity
    let above = Infinity
    let lowest = Infinity
    let highest = -Infinity
    for (let strand = offset; strand < offset + 4; strand++) {
      const distance = aWaveBias.array[strand] + cos * aWaveCos.array[strand] + sin * aWaveSin.array[strand] - y
      lowest = Math.min(lowest, distance)
      highest = Math.max(highest, distance)
      if (distance < 0) below = Math.min(below, -distance)
      else above = Math.min(above, distance)
    }
    if (!Number.isFinite(below + above)) continue
    if (Math.min(-lowest, highest) * pixelsPerLocalY > 2.5 + driftPx) visiblePhases++
    const near = Math.min(below, above)
    const room = MathUtils.smoothstep(near * pixelsPerLocalY, 2, 16)
    const centered = 2 * near / Math.max(above + below, 1e-4)
    clearance += room * (0.55 + 0.45 * centered)
  }

  return {
    clearance: clearance / HUB_CLEARANCE_PHASES.length,
    stability: visiblePhases / HUB_CLEARANCE_PHASES.length,
  }
}

function nearestDistanceSq(point, spots, skip = -1) {
  let nearest = Infinity
  for (let index = 0; index < spots.length; index++) {
    if (index === skip) continue
    const spot = spots[index]
    const dx = point.distance - spot.distance
    const dy = point.y - spot.y
    nearest = Math.min(nearest, dx * dx + dy * dy)
  }
  return nearest
}

function refineHighlightSpacing({ initial, candidates, featured, start, span, outerBand }, partners) {
  if (initial.length + featured.length < 2 || initial.length === 0) return initial

  const spots = [...featured, ...initial]
  const offset = featured.length

  // Use the initial median gap as the spacing target for this viewport.
  const distances = spots.map((spot, index) => Math.sqrt(nearestDistanceSq(spot, spots, index))).sort((a, b) => a - b)
  const gap = Math.max(1, distances[Math.floor(distances.length / 2)])
  const heights = spots.map(spot => spot.y)
  const minHeight = 0.9 * (Math.max(...heights) - Math.min(...heights))

  // Sample the upper and lower parts of each band to reward coverage across the wing.
  const bands = 6
  const probes = []
  for (let band = 0; band < bands; band++) {
    const from = start + span * band / bands
    const to = from + span / bands
    const pocket = candidates.filter(candidate => candidate.distance >= from && candidate.distance <= to)
      .sort((a, b) => a.y - b.y)
    if (pocket.length === 0) continue
    probes.push(pocket[Math.floor((pocket.length - 1) * 0.19)], pocket[Math.ceil((pocket.length - 1) * 0.81)])
  }

  function layoutCost() {
    let cost = 0
    let top = -Infinity
    let bottom = Infinity
    for (let index = 0; index < spots.length; index++) {
      const spot = spots[index]
      top = Math.max(top, spot.y)
      bottom = Math.min(bottom, spot.y)
      const ratio = Math.sqrt(nearestDistanceSq(spot, spots, index)) / gap
      const crowded = Math.max(0, 1 - ratio)
      const isolated = Math.max(0, ratio - 1.08)
      cost += 12 * crowded * crowded + 9 * isolated * isolated - 0.05 * spot.preference
        - 1.07 * spot.foreground + 2.5 * (1 - spot.stability) ** 2
    }
    for (const probe of probes) cost += 0.19 * nearestDistanceSq(probe, spots) / (gap * gap)
    // Match the coverage of the other wing without matching its selection order.
    if (partners.length > 0) {
      for (const partner of partners) cost += 0.27 * nearestDistanceSq(partner, spots) / (gap * gap)
      for (const spot of spots) cost += 0.27 * nearestDistanceSq(spot, partners) / (gap * gap)
    }
    // Keep meaningful vertical variation.
    const compressed = Math.max(0, minHeight - (top - bottom)) / gap
    return cost + 3 * compressed * compressed
  }

  let bestCost = layoutCost()
  for (let pass = 0; pass < 2; pass++) {
    for (let index = offset; index < spots.length; index++) {
      const original = spots[index]
      let best = original
      const choices = index === offset && outerBand.length ? outerBand : candidates
      for (const candidate of choices) {
        if (candidate === original || spots.includes(candidate)) continue
        spots[index] = candidate
        const cost = layoutCost()
        if (cost < bestCost - 1e-6) {
          best = candidate
          bestCost = cost
        }
        spots[index] = original
      }
      spots[index] = best
    }
  }
  return spots.slice(offset)
}

function scatterWingHighlights(candidates, targetCount, featured) {
  const unused = candidates.filter(candidate => !featured.includes(candidate))
  const count = Math.min(targetCount - featured.length, unused.length)
  if (count <= 0) return { initial: [], featured }

  const start = candidates[0].distance
  const end = candidates.at(-1).distance
  const span = Math.max(1, end - start)
  const inset = Math.min(28, span * 0.05)
  const endInset = targetCount < 3 ? inset : 0
  const minGap = MathUtils.clamp(span * 0.11, 14, 40)
  const separated = unused.filter(candidate => featured.every(spot =>
    Math.hypot(candidate.distance - spot.distance, candidate.y - spot.y) >= minGap
  ))
  const clear = separated.length >= count ? separated : unused
  const interior = clear.filter(candidate => candidate.distance >= start + inset && candidate.distance <= end - endInset)
  const pool = interior.length >= count ? interior : clear
  const stable = pool.filter(candidate => candidate.stability === 1)
  const available = stable.length >= count ? stable : pool
  // Use the same stability rule for the outer pocket as for the rest of the wing.
  const outerStart = available.at(-1).distance - Math.min(20, span * 0.045)
  const inside = available.filter(candidate => candidate.distance <= outerStart - Math.min(20, span / count * 0.25))
  const hasOuterReference = featured.some(spot => spot.distance >= outerStart)
  const hasOuterBand = targetCount >= 3 && !hasOuterReference && inside.length >= count - 1
  const outer = hasOuterBand ? available.filter(candidate => candidate.distance >= outerStart) : []
  const stableOuter = outer.filter(candidate => candidate.stability === 1)
  const usableOuter = stableOuter.length ? stableOuter : outer
  const foregroundOuter = usableOuter.filter(candidate => candidate.foreground >= 0.25)
  const outerBand = foregroundOuter.length ? foregroundOuter : usableOuter
  const body = hasOuterBand ? inside : available
  const heights = available.map(candidate => candidate.y).sort((a, b) => a - b)
  const last = heights.length - 1
  const height = heights[Math.ceil(last * 0.88)] - heights[Math.floor(last * 0.12)]
  const spacing = Math.max(span / count, 0.85 * Math.sqrt(span * height / count))
  const seed = start + span * (count < 4 ? 0.33 : 0.46)
  const initial = []
  const placed = [...featured]
  const remaining = new Set(body)

  for (let point = 0; point < count; point++) {
    let best
    let bestScore = -Infinity
    const choices = point === 0 && outerBand.length ? outerBand : remaining
    for (const candidate of choices) {
      let nearest = Infinity
      for (const spot of placed) {
        nearest = Math.min(nearest, Math.hypot(candidate.distance - spot.distance, candidate.y - spot.y))
      }
      const spread = placed.length
        ? Math.min(nearest / spacing, 1.95)
        : -Math.abs(candidate.distance - seed) / spacing
      const score = 4.3 * spread + 0.32 * candidate.preference + 1.45 * candidate.foreground
        - 2.5 * (1 - candidate.stability) ** 2
      if (score > bestScore) {
        best = candidate
        bestScore = score
      }
    }
    initial.push(best)
    placed.push(best)
    remaining.delete(best)
  }
  return { initial, candidates: body, featured, start, span, outerBand }
}

export function arrangeHubHighlights(...args) {
  return arrangeHubBuffers({ Matrix3, Vector3 }, ...args)
}

export function arrangeHubBuffers({ Matrix3, Vector3 }, geometry, lineGeometry, camera, width, height, flowAxes, { linkSides, wanderPx }) {
  if (!geometry || width <= 0 || height <= 0) return

  const { position, aPointStyle: styles, aRelativeCoord: relative, aPocketFrame: frame } = geometry.attributes
  const rest = new Vector3()
  const projected = new Vector3()
  const wings = [[], []]
  const pocketCandidates = [new Map(), new Map()]
  const visiblePockets = [new Set(), new Set()]
  const baseCount = MathUtils.clamp(Math.round((width - 280) / 150) + 1, 1, 8)
  const compact = baseCount <= 3
  const screenInset = MathUtils.clamp(width * 0.032, 14, 42)
  const worldToView = camera.matrixWorldInverse
  const projectionScale = 0.5 * height * camera.projectionMatrix.elements[5]
  const rotation = new Matrix3().setFromMatrix4(worldToView)
  const viewAxisLengths = flowAxes.map(axis => {
    const viewAxis = axis.clone().applyMatrix3(rotation)
    return Math.hypot(viewAxis.x, viewAxis.y)
  })
  const connected = new Set()
  const linePositions = lineGeometry?.getAttribute('position')
  const nodeKey = (attribute, index) => `${attribute.getX(index)},${attribute.getY(index)},${attribute.getZ(index)}`
  for (let index = 0; index < (linePositions?.count ?? 0); index++) connected.add(nodeKey(linePositions, index))

  for (let index = 0; index < styles.count; index++) {
    const tier = styles.getZ(index)
    const side = frame.getW(index)
    const u = relative.getX(index)
    const v = relative.getY(index)
    const requestedPocket = FEATURED_HUB_POCKETS.find(pocket => {
      const extension = compact ? (pocket.compactExtension ?? 0) : 0
      return u >= pocket.u - pocket.reach && u <= pocket.u + pocket.reach + extension && Math.abs(v - pocket.v) <= 0.32
    })
    if (tier < 1 && (!requestedPocket || tier < 0 || !connected.has(nodeKey(position, index)))) continue
    // Demote the generated hubs before selecting the final render tier. The graph keeps its original hubs.
    if (tier === 2) styles.setXYZ(index, Math.min(styles.getX(index), 6.6), Math.min(styles.getY(index), 0.82), 1)
    const inWing = u >= HUB_INNER_LIMIT_U && u <= HUB_OUTER_LIMIT_U
    if (!requestedPocket && !inWing) continue

    const wanderCode = relative.getW(index)
    const wanderScale = MathUtils.clamp(wanderCode - 2 * Math.floor(wanderCode * 0.5), 0, 1)
    // The shader's elliptical orbit moves at most 1.03 times its configured radius.
    const driftPx = 1.03 * wanderPx[side] * wanderScale
    const margin = Math.max(screenInset, 5 + driftPx)
    rest.fromBufferAttribute(position, index)
    projected.copy(rest).project(camera)
    const x = projected.x * width * 0.5
    const y = projected.y * height * 0.5
    if (!Number.isFinite(x + y + projected.z) || Math.abs(projected.z) > 1 || Math.abs(x) > width * 0.5 - margin || Math.abs(y) > height * 0.5 - margin) continue
    const viewDepth = -rest.applyMatrix4(worldToView).z
    const pixelsPerLocalY = viewAxisLengths[side] * projectionScale / Math.max(viewDepth, 1e-4)
    const { clearance, stability } = hubPocketClearance(geometry.attributes, index, pixelsPerLocalY, driftPx)
    const hasVisiblePocket = requestedPocket && clearance >= 0.1 && stability >= 0.65
    const canHighlightNode = tier >= 1 && inWing && clearance >= 0.16
    if (!hasVisiblePocket && !canHighlightNode) continue

    const distance = side === 0 ? -x : x
    const driftReadability = clearance * MathUtils.smoothstep(wanderScale, 0.07, 0.28)
    const depth = relative.getZ(index)
    const preference = 1.5 * stability + 1.26 * clearance + 0.55 * driftReadability
      + 0.20 * depth + (tier === 2 ? 0.06 : 0)
    const foreground = MathUtils.smoothstep(depth, 0, 0.7)
    const candidate = { index, y, distance, preference, stability, foreground }
    if (canHighlightNode) wings[side].push(candidate)
    const fallback = hasVisiblePocket && u > requestedPocket.u + requestedPocket.reach
    if (hasVisiblePocket && !fallback) visiblePockets[side].add(requestedPocket)
    if (hasVisiblePocket && stability >= 0.9) {
      const offset = Math.hypot((u - requestedPocket.u) / requestedPocket.reach, (v - requestedPocket.v) / 0.32)
      const score = offset - 0.15 * preference - 0.95 * foreground + 1.25 * (1 - stability)
      const current = pocketCandidates[side].get(requestedPocket)
      // Keep the requested pocket whenever a stable node fits there.
      if (!current || (current.fallback && !fallback) || (current.fallback === fallback && score < current.score)) {
        pocketCandidates[side].set(requestedPocket, { candidate, score, fallback })
      }
    }
  }

  // On compact wings the reference spots use the existing budget. Larger wings have room for extras.
  const sharedPockets = compact ? 0 : FEATURED_HUB_POCKETS.filter(pocket => visiblePockets.every(pockets => pockets.has(pocket))).length
  const featured = pocketCandidates.map(candidates => FEATURED_HUB_POCKETS.flatMap(pocket => {
    const match = candidates.get(pocket)
    return match ? [match.candidate] : []
  }))
  const linkedCount = Math.max(baseCount + sharedPockets, ...featured.map(spots => spots.length))
  const plans = wings.map((candidates, side) => {
    candidates.sort((a, b) => a.distance - b.distance)
    return scatterWingHighlights(candidates, linkSides ? linkedCount : baseCount + (compact ? 0 : visiblePockets[side].size), featured[side])
  })

  // Both wings use independently selected seeds, so linked placement has no leading wing.
  const seeds = plans.map(plan => [...plan.featured, ...plan.initial])
  const pairCoverage = linkSides && seeds[0].length === seeds[1].length
  for (const [side, plan] of plans.entries()) {
    for (const spot of plan.featured) styles.setXYZ(spot.index, 10.6, 0.90, 2)
    const partners = pairCoverage ? seeds[1 - side] : []
    const inOrder = [...refineHighlightSpacing(plan, partners)].sort((a, b) => a.distance - b.distance)
    for (const [index, spot] of inOrder.entries()) {
      const progress = (index + 0.5) / inOrder.length
      const emphasis = 1 - Math.abs(2 * progress - 1)
      styles.setXYZ(spot.index, 9.5 + 1.6 * emphasis, 0.81 + 0.09 * emphasis, 2)
    }
  }
}
