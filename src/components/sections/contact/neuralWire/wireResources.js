import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  acquireGeometryWorkerClient, releaseGeometryWorkerClient, buildSideWireAsync, buildMergedNeuralFieldAsync,
} from './geometryBuildClient.js'
import { reconstructSideWireData, reconstructMergedNeuralField } from './geometryTransfer.js'
import { disposeNeuralField } from './neuralFieldGeometry.js'
import { createGlowTexture, generateSideWireData, getGeometryCacheKey } from './generateWireGeometry.js'

/** Dispose each geometry in an idle entry once, including nested compatibility aliases. */
export function disposeWireDataEntry(entry) {
  if (!entry || entry.disposed || entry.refCount > 0) return
  entry.disposed = true
  const seen = new Set()
  const geometries = new Set()
  function collect(value) {
    if (!value || typeof value !== 'object' || ArrayBuffer.isView(value) || seen.has(value)) return
    seen.add(value)
    if (value instanceof THREE.BufferGeometry) {
      geometries.add(value)
      return
    }
    for (const child of Object.values(value)) collect(child)
  }
  collect(entry)
  for (const geometry of geometries) geometry.dispose()
}

/** Entries have no idle lifetime. The last committed owner releases the GPU data. */
function createGeometryCache(dispose) {
  const entries = new Map()

  function retain(key, create) {
    let entry = entries.get(key)
    if (!entry && create) {
      entry = { key, data: create(), refCount: 0, disposed: false }
      entries.set(key, entry)
    }
    if (entry) entry.refCount++
    return entry
  }

  function release(entry) {
    if (entries.get(entry.key) !== entry) return
    if (--entry.refCount === 0) {
      entries.delete(entry.key)
      dispose(entry)
    }
  }
  return { retain, release }
}

export function createWireGeometryCache() {
  const cache = createGeometryCache(disposeWireDataEntry)
  return {
    ...cache,
    acquire(side, config) {
      return cache.retain(getGeometryCacheKey(side, config), () => generateSideWireData(side, config))
    },
  }
}

const wireCache = createWireGeometryCache()
const fieldCache = createGeometryCache(entry => disposeNeuralField(entry.data))
const glowTextures = new Map()

/** Retain one shared radial sprite per pixel size across mounted wings. */
export function acquireGlowTexture(size) {
  let entry = glowTextures.get(size)
  if (!entry) {
    entry = { texture: createGlowTexture(size), refCount: 0 }
    glowTextures.set(size, entry)
  }
  entry.refCount++
  return entry.texture
}

/** Hooks pass their texture so a stale cleanup cannot release its replacement. */
export function releaseGlowTexture(size, texture) {
  const entry = glowTextures.get(size)
  if (!entry || (texture !== undefined && entry.texture !== texture)) return
  entry.refCount--
  if (entry.refCount === 0) {
    glowTextures.delete(size)
    entry.texture?.dispose()
  }
}

function disposeOwned(resource) {
  resource?.dispose()
}

function createResourceOwner(acquire, release) {
  let current = null
  const owner = {
    retain(publish) {
      if (current) return
      const resource = acquire()
      current = { owner, resource }
      publish(current)
    },
    release() {
      if (!current) return
      const { resource } = current
      current = null
      release(resource)
    },
  }
  return owner
}

/**
 * Render only prepares an owner. Publish its resource during the layout commit
 * so a key change cannot paint a partial ribbon. Release in passive cleanup,
 * after R3F detaches the previous meshes. StrictMode replay retains afresh.
 */
export function useCommittedResource(acquire, release = disposeOwned) {
  const owner = useMemo(() => createResourceOwner(acquire, release), [acquire, release])
  const [current, setCurrent] = useState(null)
  useLayoutEffect(() => owner.retain(setCurrent), [owner])
  useEffect(() => owner.release, [owner])
  return current?.owner === owner ? current.resource : null
}

// A subscription holds the old entry while the next request runs. Retire it
// only after R3F has committed the replacement, even if React skips a render.
function createGeometryOwner(cache, build, reconstruct) {
  let current = null
  let notify = null
  let request = null
  const retired = []
  const slotKey = Symbol()

  function select(key, payload) {
    if (current?.key === key) return
    const next = cache.retain(key, payload && (() => reconstruct(payload)))
    if (!next) return
    if (current) retired.push(current)
    current = next
    notify?.()
  }

  function releaseRetired(entry) {
    if (entry !== current) return
    for (const previous of retired) cache.release(previous)
    retired.length = 0
  }

  return {
    snapshot: () => current,
    subscribe(listener) {
      notify = listener
      return () => { notify = null }
    },
    prepare(key) {
      select(key)
      return () => request?.abort()
    },
    load(key) {
      if (current?.key === key) return
      const controller = new AbortController()
      request = controller
      const { signal } = controller
      build(JSON.parse(key), { signal, slotKey }).then(payload => {
        if (payload && !signal.aborted && request === controller) select(key, payload)
      })
      return () => controller.abort()
    },
    releaseRetired,
    dispose() {
      request?.abort()
      releaseRetired(current)
      if (current) cache.release(current)
      current = null
    },
  }
}

function useAsyncGeometry(key, cache, build, reconstruct) {
  const invalidate = useThree(state => state.invalidate)
  const [owner] = useState(() => createGeometryOwner(cache, build, reconstruct))
  const entry = useSyncExternalStore(owner.subscribe, owner.snapshot)

  useLayoutEffect(() => owner.prepare(key), [owner, key])
  useEffect(() => {
    acquireGeometryWorkerClient()
    return () => {
      owner.dispose()
      releaseGeometryWorkerClient()
    }
  }, [owner])
  useEffect(() => owner.load(key), [owner, key])
  useLayoutEffect(() => {
    if (entry) invalidate()
  }, [entry, invalidate])
  useEffect(() => owner.releaseRetired(entry), [owner, entry])
  return entry?.data
}

/** Only baked palette values affect the draw buffers. Opacity and glow stay uniforms. */
export function useSideWireData(side, config, theme) {
  const { primaryWire, secondaryWire, connectionNode, highlightNode, ribbonAuraScale } = theme
  const key = JSON.stringify({
    ...JSON.parse(getGeometryCacheKey(side, config)),
    theme: { primaryWire, secondaryWire, connectionNode, highlightNode, ribbonAuraScale },
  })
  return useAsyncGeometry(key, wireCache, buildSideWireAsync, reconstructSideWireData)
}

export function useMergedNeuralField(key) {
  return useAsyncGeometry(key, fieldCache, buildMergedNeuralFieldAsync, reconstructMergedNeuralField)
}

/** The material borrows this texture for the lifetime of its subscription. */
export function useGlowTexture(size) {
  const acquire = useCallback(() => acquireGlowTexture(size), [size])
  const release = useCallback(texture => releaseGlowTexture(size, texture), [size])
  return useCommittedResource(acquire, release)
}
