const seconds = (ms: number) => {
  const count = Math.ceil(ms / 1000);
  return `${count} ${count === 1 ? "second" : "seconds"}`;
};

export async function readIndex(
  fetcher: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>,
  endpoint: string,
  cap: number,
  timeout: number,
): Promise<unknown> {
  const controller = new AbortController();
  const { signal } = controller;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const cancel = () => {
    void reader?.cancel().catch(() => {});
  };
  // What went wrong, in words a person at an MCP client can act on. Never
  // the response body: it isn't ours to repeat.
  let problem = "it can't be reached";
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, timeout);
  async function read() {
    const response = await fetcher(endpoint, {
      headers: { accept: "application/json" },
      redirect: "error",
      signal,
    });
    reader = response.body?.getReader();
    if (signal.aborted) {
      cancel();
      throw Error();
    }
    if (response.redirected) {
      problem = "it redirected the request";
      throw Error();
    }
    if (!response.ok) {
      problem = `it answered HTTP ${response.status}`;
      throw Error();
    }
    if (
      !reader ||
      response.headers
        .get("content-type")
        ?.split(";")[0]
        ?.trim()
        .toLowerCase() !== "application/json"
    ) {
      problem = "it didn't answer with JSON";
      throw Error();
    }
    if (Number(response.headers.get("content-length")) > cap)
      throw RangeError();
    const data = new Uint8Array(cap);
    let n = 0;
    for (let i = 0; i < 32768; i++) {
      const part = await reader.read();
      signal.throwIfAborted();
      if (part.done) {
        problem = "its answer isn't valid JSON";
        return JSON.parse(
          new TextDecoder("utf8", { fatal: true }).decode(data.subarray(0, n)),
        );
      }
      problem = "its answer was cut off";
      if (n + part.value.byteLength > cap) throw RangeError();
      data.set(part.value, n);
      n += part.value.byteLength;
    }
    throw RangeError();
  }
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(Error()), { once: true }),
      ),
    ]);
  } catch (e) {
    cancel();
    throw Error(
      e instanceof RangeError
        ? "Registry response is too large"
        : `Registry request failed: ${
            expired ? `it didn't answer within ${seconds(timeout)}` : problem
          }`,
    );
  } finally {
    clearTimeout(timer);
    controller.abort();
    reader?.releaseLock();
  }
}
