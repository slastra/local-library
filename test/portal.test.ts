import { beforeEach, describe, expect, it } from 'vitest'
import { forgetSignIns, portalAnswer, signIn } from '../server/utils/portal'

const portal = '10.97.0.1'
const phone = '10.97.0.61'
const ask = (host: string | undefined, path = '/', localAddress = portal, client = phone) =>
  portalAnswer({ localAddress, host, path, client }, portal, 1000)

beforeEach(() => forgetSignIns())

describe('captive portal', () => {
  it('sends a new phone\'s online checks to the welcome page', () => {
    expect(ask('connectivitycheck.gstatic.com', '/generate_204')).toEqual({ redirect: 'http://10.97.0.1/welcome' })
    expect(ask('captive.apple.com', '/hotspot-detect.html', '::ffff:10.97.0.1')).toEqual({ redirect: 'http://10.97.0.1/welcome' })
    expect(ask(undefined)).toEqual({ redirect: 'http://10.97.0.1/welcome' })
  })

  it('lets the checks pass once the phone is done, and sends typed addresses home', () => {
    signIn(phone, 0)
    expect(ask('connectivitycheck.gstatic.com', '/generate_204')).toMatchObject({ status: 204 })
    expect(ask('www.google.com', '/gen_204')).toMatchObject({ status: 204 })
    expect(ask('captive.apple.com', '/hotspot-detect.html')).toMatchObject({ status: 200, body: expect.stringContaining('Success') })
    expect(ask('www.msftconnecttest.com', '/connecttest.txt')).toMatchObject({ body: 'Microsoft Connect Test' })
    expect(ask('detectportal.firefox.com', '/success.txt?ipv4')).toMatchObject({ body: 'success\n' })
    expect(ask('example.com', '/news')).toEqual({ redirect: 'http://10.97.0.1/' })
    // Another phone still gets the welcome page.
    expect(ask('captive.apple.com', '/hotspot-detect.html', portal, '10.97.0.62')).toEqual({ redirect: 'http://10.97.0.1/welcome' })
  })

  it('signing in lasts a day', () => {
    signIn(phone, 0)
    expect(portalAnswer({ localAddress: portal, host: 'captive.apple.com', path: '/', client: phone }, portal, 25 * 3600_000))
      .toEqual({ redirect: 'http://10.97.0.1/welcome' })
  })

  it('treats the library\'s own name as the library', () => {
    expect(portalAnswer({ localAddress: portal, host: 'library.local', path: '/', client: phone }, portal, 1000, 'library.local')).toBeNull()
    expect(portalAnswer({ localAddress: portal, host: 'captive.apple.com', path: '/', client: phone }, portal, 1000, 'library.local'))
      .toEqual({ redirect: 'http://library.local/welcome' })
    signIn(phone, 0)
    expect(portalAnswer({ localAddress: portal, host: 'example.com', path: '/', client: phone }, portal, 1000, 'library.local'))
      .toEqual({ redirect: 'http://library.local/' })
  })

  it('leaves the library itself and every other network alone', () => {
    expect(ask('10.97.0.1')).toBeNull()
    expect(ask('10.97.0.1:80', '/welcome')).toBeNull()
    expect(ask('library.example', '/', '192.0.2.10')).toBeNull()
    expect(ask('captive.apple.com', '/', '127.0.0.1')).toBeNull()
    expect(portalAnswer({ localAddress: portal, host: 'captive.apple.com', path: '/', client: phone }, '')).toBeNull()
  })
})
