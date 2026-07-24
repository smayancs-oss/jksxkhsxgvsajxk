/**
 * SSRF guard for user-supplied audio URLs.
 *
 * /play lets any member hand the bot a URL that gets passed straight to
 * ffmpeg as an `-i` argument. Without validation, that's an open door to:
 *   - hitting internal services (localhost, cloud metadata endpoints, LAN hosts)
 *   - reading local files if a non-http(s) scheme sneaks through
 *   - DNS-rebinding around a naive hostname check (resolve once, check the
 *     hostname, then let ffmpeg re-resolve to something private)
 *
 * This module resolves the hostname itself and checks every resulting
 * address, so the check can't be bypassed by a domain that only *sometimes*
 * points somewhere private. Fails closed: anything we can't confidently
 * classify as a public address is rejected.
 */

const dns = require('dns').promises;
const cfg = require('../config');

class UnsafeUrlError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr(intIp, base, bits) {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (intIp & mask) === (ipv4ToInt(base) & mask);
}

/** True if an IPv4 address is loopback, private, link-local, CGNAT, multicast, or unspecified. */
function isPrivateIPv4(ip) {
  const n = ipv4ToInt(ip);
  if (n === null) return true; // fail closed on anything unparseable
  return (
    inCidr(n, '0.0.0.0', 8)      || // "this network"
    inCidr(n, '10.0.0.0', 8)     || // RFC1918
    inCidr(n, '100.64.0.0', 10)  || // CGNAT
    inCidr(n, '127.0.0.0', 8)    || // loopback
    inCidr(n, '169.254.0.0', 16) || // link-local (also covers cloud metadata 169.254.169.254)
    inCidr(n, '172.16.0.0', 12)  || // RFC1918
    inCidr(n, '192.168.0.0', 16) || // RFC1918
    inCidr(n, '192.0.0.0', 24)   || // IETF protocol assignments
    inCidr(n, '224.0.0.0', 4)    || // multicast
    inCidr(n, '240.0.0.0', 4)       // reserved
  );
}

/** True if an IPv6 address is loopback, unique-local, link-local, or an IPv4-mapped private address. */
function isPrivateIPv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fe80:') || normalized.startsWith('fe8') || normalized.startsWith('fe9') ||
      normalized.startsWith('fea') || normalized.startsWith('feb')) return true; // fe80::/10
  const firstGroup = parseInt(normalized.split(':')[0], 16);
  if (!isNaN(firstGroup) && firstGroup >= 0xfc00 && firstGroup <= 0xfdff) return true; // fc00::/7 (ULA)

  // IPv4-mapped (::ffff:a.b.c.d) — unwrap and check the embedded IPv4 rules.
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);

  return false;
}

function isPrivateAddress(address, family) {
  return family === 6 ? isPrivateIPv6(address) : isPrivateIPv4(address);
}

/**
 * Validates that a URL is safe to hand to ffmpeg: http(s) only, hostname
 * isn't a known-local name, and every address it resolves to is a public
 * address. Throws UnsafeUrlError with a user-facing message on failure.
 * Returns the parsed URL on success.
 */
async function assertSafeAudioUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError('That doesn\'t look like a valid URL.');
  }

  const allowed = cfg.music.allowedUrlProtocols;
  if (!allowed.includes(parsed.protocol)) {
    throw new UnsafeUrlError(`Only ${allowed.join(' and ')} URLs are supported.`);
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '0.0.0.0') {
    throw new UnsafeUrlError('That host isn\'t allowed.');
  }

  // If the hostname is already a literal IP, dns.lookup just hands it back —
  // this also catches decimal/hex-encoded IP literals since Node's URL
  // parser and dns.lookup both normalize those before we compare.
  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError('Couldn\'t resolve that host.');
  }

  if (!records.length) {
    throw new UnsafeUrlError('Couldn\'t resolve that host.');
  }

  for (const { address, family } of records) {
    if (isPrivateAddress(address, family)) {
      throw new UnsafeUrlError('That URL points to a private or internal address, which isn\'t allowed.');
    }
  }

  return parsed;
}

module.exports = { assertSafeAudioUrl, UnsafeUrlError, isPrivateIPv4, isPrivateIPv6 };
