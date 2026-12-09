import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isAllowedRequest } from './request-policy'

const rendererRoot = resolve('out', 'renderer')
const fileUrl = (...parts: string[]): string => pathToFileURL(join(rendererRoot, ...parts)).href

describe('isAllowedRequest', () => {
  it('allows the renderer files of the app', () => {
    expect(isAllowedRequest(fileUrl('index.html'), { rendererRoot })).toBe(true)
    expect(isAllowedRequest(fileUrl('assets', 'index.js'), { rendererRoot })).toBe(true)
  })

  it('blocks files outside the renderer folder', () => {
    const outside = pathToFileURL(resolve('package.json')).href
    expect(isAllowedRequest(outside, { rendererRoot })).toBe(false)
    expect(isAllowedRequest(fileUrl('..', 'main', 'index.js'), { rendererRoot })).toBe(false)
  })

  it('blocks a sibling folder whose name starts with the renderer folder name', () => {
    const sibling = pathToFileURL(resolve('out', 'renderer-evil', 'x.js')).href
    expect(isAllowedRequest(sibling, { rendererRoot })).toBe(false)
  })

  it('blocks a file: URL on another host (UNC share)', () => {
    expect(isAllowedRequest('file://host/share/x.js', { rendererRoot })).toBe(false)
  })

  it('refuses, without throwing, a file: URL with an encoded backslash or slash', () => {
    const root = pathToFileURL(rendererRoot).href
    const backslash = `${root}/a%5C..%5C..%5Cmain%5Cindex.js`
    const slash = `${root}/a%2F..%2F..%2Fmain%2Findex.js`
    expect(() => isAllowedRequest(backslash, { rendererRoot })).not.toThrow()
    expect(isAllowedRequest(backslash, { rendererRoot })).toBe(false)
    expect(isAllowedRequest(slash, { rendererRoot })).toBe(false)
  })

  it('refuses, without throwing, when the dev server URL is malformed', () => {
    const policy = { rendererRoot, devServerUrl: 'not a url' }
    expect(isAllowedRequest('http://localhost:5173/', policy)).toBe(false)
  })

  it('blocks the network in production', () => {
    expect(isAllowedRequest('https://example.com/', { rendererRoot })).toBe(false)
    expect(isAllowedRequest('http://localhost:5173/', { rendererRoot })).toBe(false)
    expect(isAllowedRequest('ftp://example.com/file', { rendererRoot })).toBe(false)
    expect(isAllowedRequest('not a url', { rendererRoot })).toBe(false)
  })

  it('allows only the dev server in development', () => {
    const policy = { rendererRoot, devServerUrl: 'http://localhost:5173' }
    expect(isAllowedRequest('http://localhost:5173/src/main.tsx', policy)).toBe(true)
    expect(isAllowedRequest('ws://localhost:5173/', policy)).toBe(true)
    expect(isAllowedRequest('http://localhost:8080/', policy)).toBe(false)
    expect(isAllowedRequest('https://example.com/', policy)).toBe(false)
  })

  it('allows in-memory data and blob URLs', () => {
    expect(isAllowedRequest('data:image/png;base64,AAAA', { rendererRoot })).toBe(true)
    expect(isAllowedRequest('blob:file:///1234', { rendererRoot })).toBe(true)
  })
})
