import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export async function assertPublicHttpUrl(url: string) {
  const parsed = parseHttpUrl(url);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (isBlockedHostname(hostname)) {
    throw new Error("Only public website URLs can be crawled.");
  }

  if (isIP(hostname)) {
    if (!isPublicIp(hostname)) {
      throw new Error("Only public website URLs can be crawled.");
    }
    return parsed;
  }

  const addresses = await lookup(hostname, {
    all: true,
    verbatim: true,
  });

  if (addresses.length === 0 || addresses.some((address) => !isPublicIp(address.address))) {
    throw new Error("Only public website URLs can be crawled.");
  }

  return parsed;
}

function parseHttpUrl(url: string) {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    throw new Error("URL must be a valid http or https URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("URL must be a valid http or https URL.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Only public website URLs can be crawled.");
  }

  return parsed;
}

function isBlockedHostname(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "0" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  );
}

export function isPublicIp(address: string) {
  return isIP(address) === 4 ? isPublicIpv4(address) : isPublicIpv6(address);
}

function isPublicIpv4(address: string) {
  const parts = address.split(".").map(Number);
  const [first, second, third] = parts;

  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) {
    return false;
  }

  if (first === 0 || first === 10 || first === 127 || first >= 224) return false;
  if (first === 100 && second >= 64 && second <= 127) return false;
  if (first === 169 && second === 254) return false;
  if (first === 172 && second >= 16 && second <= 31) return false;
  if (first === 192 && second === 168) return false;
  if (first === 192 && second === 0 && (third === 0 || third === 2)) return false;
  if (first === 198 && (second === 18 || second === 19)) return false;
  if (first === 198 && second === 51 && third === 100) return false;
  if (first === 203 && second === 0 && third === 113) return false;

  return true;
}

function isPublicIpv6(address: string) {
  const normalized = address.toLowerCase();

  if (
    normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("fec") ||
    normalized.startsWith("fed") ||
    normalized.startsWith("fee") ||
    normalized.startsWith("fef") ||
    normalized.startsWith("ff") ||
    normalized.startsWith("64:ff9b:") ||
    normalized === "64:ff9b::" ||
    normalized.startsWith("100:") ||
    normalized.startsWith("2001:0:") ||
    normalized.startsWith("2001:2:") ||
    normalized.startsWith("2001:10:") ||
    normalized.startsWith("2001:db8:") ||
    normalized.startsWith("2002:")
  ) {
    return false;
  }

  if (normalized.startsWith("::ffff:")) {
    return isPublicIpv4(normalized.replace("::ffff:", ""));
  }

  return true;
}
