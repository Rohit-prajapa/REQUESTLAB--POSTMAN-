import axios, { type AxiosResponse } from "axios";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import type { Readable } from "node:stream";

import { validateTargetUrl } from "./target-url.js";

const MAX_RESPONSE_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE = 1024 * 1024;
const REQUEST_TIMEOUT = 15_000;

export interface SafeRequestInput {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export async function executeSafeRequest(
  input: SafeRequestInput,
): Promise<AxiosResponse<string>> {
  const { url, addresses } = await validateTargetUrl(input.url);

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

  const pinnedLookup: LookupFunction = ((
    requestedHostname: string,
    options: unknown,
    callback: (...args: any[]) => void,
  ) => {
    if (requestedHostname.toLowerCase() !== hostname) {
      callback(new Error("Unexpected DNS lookup hostname"));
      return;
    }

    const all =
      typeof options === "object" &&
      options !== null &&
      "all" in options &&
      options.all === true;

    if (all) {
      callback(null, addresses);
      return;
    }

    callback(null, addresses[0].address, addresses[0].family);
  }) as LookupFunction;

  const httpAgent = new http.Agent({
    lookup: pinnedLookup,
    keepAlive: false,
  });

  const httpsAgent = new https.Agent({
    lookup: pinnedLookup,
    keepAlive: false,
  });

  try {
    const response = await axios.request<Readable>({
      url: url.toString(),
      method: input.method,
      headers: input.headers,
      data: input.body,
      timeout: REQUEST_TIMEOUT,
      maxRedirects: 0,
      maxBodyLength: MAX_REQUEST_SIZE,
      responseType: "stream",
      validateStatus: () => true,
      proxy: false,
      httpAgent,
      httpsAgent,
    });

    const chunks: Buffer[] = [];
    let totalSize = 0;

    for await (const chunk of response.data) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);

      totalSize += buffer.length;

      if (totalSize > MAX_RESPONSE_SIZE) {
        response.data.destroy();
        throw new Error("Target response exceeds the 5 MB limit");
      }

      chunks.push(buffer);
    }

    return {
      ...response,
      data: Buffer.concat(chunks).toString("utf8"),
    };
  } finally {
    httpAgent.destroy();
    httpsAgent.destroy();
  }
}
