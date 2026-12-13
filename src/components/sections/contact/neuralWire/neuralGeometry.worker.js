import { Box3 } from 'three/src/math/Box3.js'
import { Vector3 } from 'three/src/math/Vector3.js'
import { Matrix3 } from 'three/src/math/Matrix3.js'
import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Quaternion } from 'three/src/math/Quaternion.js'
import { Euler } from 'three/src/math/Euler.js'
import { Color } from 'three/src/math/Color.js'
import { BufferAttribute } from 'three/src/core/BufferAttribute.js'
import { generateSideWireBuffers } from './generateWireGeometry.js'
import { generateMergedNeuralFieldBuffers } from './neuralFieldGeometry.js'
import { collectTransferableBuffers } from './geometryTransfer.js'

const math = { Box3, Vector3, Matrix3, Matrix4, Quaternion, Euler, Color, BufferAttribute }

self.onmessage = ({ data: { requestId, kind, params } }) => {
  const started = performance.now()
  try {
    let payload
    if (kind === 'build-side-wire') payload = generateSideWireBuffers(params, math)
    else if (kind === 'build-merged-neural-field') payload = generateMergedNeuralFieldBuffers(params, math)
    else throw new Error(`Unknown geometry job: ${kind}`)

    const buffers = collectTransferableBuffers(payload)
    const workerDurationMs = performance.now() - started
    self.postMessage({ requestId, ok: true, payload, workerDurationMs }, buffers)
  } catch (error) {
    self.postMessage({ requestId, ok: false, error: String(error?.message ?? error) })
  }
}
