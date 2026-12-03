import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

export interface ValidatedTarget {
  url: URL;
  addresses: Array<{
    address: string;
    family: number;
  }>;
}

export async function validateTargetUrl(
  input: string,
): Promise<ValidatedTarget> {
  let url: URL;

  try {
    url = new URL(input);
  } catch {
    throw new Error("Invalid target URL");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Only HTTP and HTTPS URLs are allowed");
  }

  if (url.username || url.password) {
    throw new Error("URL credentials are not allowed");
  }

  if (!url.hostname) {
    throw new Error("Target hostname is required");
  }

  const hostname = url.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Local network hostnames are not allowed");
  }

  let addresses: Array<{
    address: string;
    family: number;
  }>;

  try {
    const directFamily = isIP(hostname);

    if (directFamily) {
      addresses = [
        {
          address: hostname,
          family: directFamily,
        },
      ];
    } else {
      addresses = await lookup(hostname, {
        all: true,
        verbatim: true,
      });
    }
  } catch {
    throw new Error("Unable to resolve target hostname");
  }

  if (addresses.length === 0) {
    throw new Error("Target hostname has no valid IP addresses");
  }

  for (const entry of addresses) {
    const actualFamily = isIP(entry.address);

    if (!actualFamily || actualFamily !== entry.family) {
      throw new Error("Invalid target IP address");
    }

    let parsedAddress: ipaddr.IPv4 | ipaddr.IPv6;

    try {
      parsedAddress = ipaddr.process(entry.address);
    } catch {
      throw new Error("Invalid target IP address");
    }

    if (parsedAddress.range() !== "unicast") {
      throw new Error("Private or reserved network addresses are blocked");
    }
  }

  return {
    url,
    addresses,
  };
}
