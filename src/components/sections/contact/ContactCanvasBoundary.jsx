import { Component } from 'react'

/**
 * Contains React render and lifecycle errors for one Contact canvas.
 * @extends {Component<{
 *   children: import('react').ReactNode,
 *   fallback?: import('react').ReactNode,
 *   onError?: (error: Error, info: import('react').ErrorInfo) => void,
 *   resetKey: number
 * }>}
 */
export default class ContactCanvasBoundary extends Component {
  state = { hasError: false, resetKey: this.props.resetKey }

  static getDerivedStateFromProps({ resetKey }, state) {
    return resetKey === state.resetKey ? null : { resetKey, hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    this.props.onError?.(error, errorInfo)
  }

  render() {
    const { children, fallback = null } = this.props
    return this.state.hasError ? fallback : children
  }
}
