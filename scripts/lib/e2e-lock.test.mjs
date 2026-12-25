import { setTimeout as sleep } from 'node:timers/promises'
import { expect, test } from 'vitest'
import { tryLock, waitForLock } from './e2e-lock.mjs'

const pipe = (name) => `\\\\.\\pipe\\book-reader-test-${process.pid}-${name}`

test('only one owner at a time, and a released lock is free again', async () => {
  const release = await tryLock(pipe('one'))
  expect(release).not.toBeNull()
  expect(await tryLock(pipe('one'))).toBeNull()
  await release()
  const again = await tryLock(pipe('one'))
  expect(again).not.toBeNull()
  await again()
})

test('a second run waits, says so once, and starts when the first ends', async () => {
  const order = []
  const release = await waitForLock(pipe('two'))
  const second = waitForLock(pipe('two'), { onWait: () => order.push('waiting'), pollMs: 5 }).then((free) => {
    order.push('second starts')
    return free
  })
  await expect.poll(() => order).toEqual(['waiting'])
  await sleep(30)
  expect(order).toEqual(['waiting'])
  await release()
  const releaseSecond = await second
  expect(order).toEqual(['waiting', 'second starts'])
  await releaseSecond()
})
